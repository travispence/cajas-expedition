"""Fit the expedition terrain and bake water appearance from the original IGM lake polygons.

Build dependencies: NumPy, SciPy, Shapely 2, Pillow and pmtiles.
Pass the Cuenca Terrain-RGB archive with --dem. The stored IGM rings are used
unless --lakes supplies the original GeoJSON to refresh them.
All outputs go in experiments/flight/data; the static player loads the prepared files.
"""
import argparse
import io
import json
import math
import random
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image
from pmtiles.reader import MmapSource, Reader
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely import contains_xy, distance, make_valid, points
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polylabel, unary_union
from shapely.strtree import STRtree

DATA = Path(__file__).resolve().parents[1] / 'experiments/flight/data'
EPSILON = 1e-7


def parts(geometry, kind):
    if geometry.is_empty:
        return
    if geometry.geom_type == kind:
        yield geometry
    elif hasattr(geometry, 'geoms'):
        for part in geometry.geoms:
            yield from parts(part, kind)


def grid_bounds(geometry, nx, ny, margin=0):
    left, bottom, right, top = geometry.bounds
    return (range(max(0, math.floor(left - margin)), min(nx, math.ceil(right + margin) + 1)),
            range(max(0, math.floor(bottom - margin)), min(ny, math.ceil(top + margin) + 1)))


def read_outlines(meta, geojson):
    west, south, *_ = meta['bounds']
    mx, my = meta['metresPerDegree']
    cell = meta['cell']
    by_area = defaultdict(list)
    for feature in json.loads(geojson.read_text())['features']:
        by_area[round(feature['properties']['Shape.STArea()'])].append(feature)
    ids = set()
    for lake in meta['lakes']:
        matches = []
        for feature in by_area[lake['area']]:
            geometry = feature['geometry']
            if geometry['type'] != 'Polygon':
                continue
            rings = [[((lon - west) * mx / cell, (lat - south) * my / cell)
                      for lon, lat in ring] for ring in geometry['coordinates']]
            # The stored centre is the mean of the original exterior, including its closing point.
            centre = np.mean(rings[0], axis=0)
            if np.linalg.norm(centre - [lake['x'], lake['y']]) < .025:
                matches.append((feature['properties']['OBJECTID'], rings))
        if len(matches) != 1 or matches[0][0] in ids:
            raise ValueError(f"Ambiguous IGM polygon at {lake['x']}, {lake['y']}")
        source_id, rings = matches[0]
        ids.add(source_id)
        lake['sourceId'] = source_id
        paths = [[[round(x, 5), round(y, 5)] for x, y in ring[:-1]] for ring in rings]
        lake['outline'] = paths[0]
        if paths[1:]:
            lake['islands'] = paths[1:]
        elif 'islands' in lake:
            del lake['islands']


def lake_polygons(rings):
    outlines = [unary_union(list(parts(make_valid(Polygon(outer, islands)), 'Polygon')))
                for outer, islands in rings]
    # Keep the original shoreline outside the DEM when baking colours at the edge of the world.
    tree = STRtree(outlines)
    natural = [None] * len(outlines)
    for i in sorted(range(len(outlines)), key=lambda i: (-outlines[i].area, i)):
        outline = outlines[i]
        nearby = [natural[j].buffer(.01) for j in tree.query(outline.buffer(.01)) if natural[j] is not None]
        adjusted = outline.difference(unary_union(nearby)) if nearby else outline
        natural[i] = unary_union(list(parts(adjusted, 'Polygon')))
    return natural


def rounded_shores(meta, rings, sites):
    cell = meta['cell']
    half_x, half_z = (meta['nx'] - 1) * cell / 2, (meta['ny'] - 1) * cell / 2
    lines = [river['line'] for river in sites['rivers']] + sites['channels'] + sites['drainage']['lines']
    streams = STRtree([LineString([((x + half_x) / cell, (half_z - z) / cell) for x, z in line])
                       for line in lines if len(line) > 1])
    source = [Polygon(outer, islands) for outer, islands in rings]
    lakes = STRtree(source)
    cosine = math.cos(math.radians(18))
    rounded = []
    for i, (outer, islands) in enumerate(rings):
        before = source[i]
        rng = random.Random(meta['lakes'][i]['sourceId'])
        outline = []
        for j, vertex in enumerate(outer):
            reach = rng.uniform(4.5, 10) / cell
            x, y = vertex
            px, py = outer[j - 1]
            nx, ny = outer[(j + 1) % len(outer)]
            incoming, outgoing = math.hypot(x - px, y - py), math.hypot(nx - x, ny - y)
            corner = Point(vertex)
            other = lakes.query(corner, predicate='dwithin', distance=2 * reach)
            if (min(incoming, outgoing) * cell < 1.2
                    or ((x - px) * (nx - x) + (y - py) * (ny - y)) >= cosine * incoming * outgoing
                    or streams.query(corner, predicate='dwithin', distance=math.sqrt(2) + .3).size
                    or any(k != i for k in other)):
                outline.append(vertex)
                continue
            start = min(.40, reach / incoming)
            end = min(.40, reach / outgoing)
            a = (x + (px - x) * start, y + (py - y) * start)
            b = (x + (nx - x) * end, y + (ny - y) * end)
            wedge = Polygon([a, vertex, b])
            # Keep the sampled water mask and elevations fixed at the 40 m nodes.
            xs, ys = grid_bounds(wedge, meta['nx'], meta['ny'], EPSILON)
            if any(wedge.distance(Point(gx, gy)) < EPSILON for gy in ys for gx in xs):
                outline.append(vertex)
                continue
            segments = max(3, min(7, math.ceil((start * incoming + end * outgoing) * cell / 2)))
            for step in range(segments + 1):
                t = step / segments
                s = 1 - t
                outline.append([round(s * s * a[0] + 2 * s * t * x + t * t * b[0], 6),
                                round(s * s * a[1] + 2 * s * t * y + t * t * b[1], 6)])
        after = Polygon(outline, islands)
        if not before.is_valid or not after.is_valid or abs(after.area - before.area) > .01 * before.area:
            outline = outer
        rounded.append((outline, islands))
    return rounded


def original_grid(archive, meta):
    """Sample the source zoom-12 Terrain-RGB at the expedition nodes, before lake flattening."""
    west, south, *_ = meta['bounds']
    mx, my = meta['metresPerDegree']
    gx, gy = np.meshgrid(np.arange(meta['nx']), np.arange(meta['ny']))
    lon = west + gx * meta['cell'] / mx
    lat = south + gy * meta['cell'] / my
    tx = (lon + 180) / 360 * 4096
    ty = (1 - np.arcsinh(np.tan(np.deg2rad(lat))) / np.pi) * 2048
    left, top = int(tx.min()), int(ty.min())
    with archive.open('rb') as file:
        reader = Reader(MmapSource(file))
        rows = []
        for y in range(top, int(ty.max()) + 1):
            tiles = []
            for x in range(left, int(tx.max()) + 1):
                rgb = np.asarray(Image.open(io.BytesIO(reader.get(12, x, y))).convert('RGB'), dtype=np.int32)
                size = rgb.shape[0]
                tiles.append((rgb[..., 0] * 65536 + rgb[..., 1] * 256 + rgb[..., 2]) * .1 - 10000)
            rows.append(np.hstack(tiles))
    heights = map_coordinates(np.vstack(rows), [(ty - top) * size, (tx - left) * size], order=1, mode='nearest')
    return gaussian_filter(heights, 1.1)


def fit_nodes(meta, shores, original, packed):
    nx, ny = meta['nx'], meta['ny']
    source_heights = (packed & 0x7fff) * .25
    source_water = (packed >> 15).astype(bool)
    heights = np.where(source_water, original, source_heights)
    water = np.zeros((ny, nx), dtype=bool)
    levels = [lake['level'] for lake in meta['lakes']]
    for i, shore in enumerate(shores):
        if shore.is_empty:
            continue
        xs, ys = grid_bounds(shore, nx, ny, .5)
        gx, gy = np.meshgrid(xs, ys)
        locations = points(gx, gy)
        offset = distance(shore, locations)
        inside = offset <= EPSILON
        if inside.any():
            wet = gy[inside], gx[inside]
            estimate = round(float(np.percentile(original[wet], 20)), 1)
            # Use the raw DEM estimate for gross conflicts with the source basin.
            if abs(levels[i] - estimate) > 60:
                print(f"{meta['lakes'][i]['name']}: {levels[i]} m -> {estimate} m for display")
                levels[i] = estimate
            heights[wet] = levels[i]
            water[wet] = True
        bank = (~water[gy, gx]) & (offset < .5)
        y, x = gy[bank], gx[bank]
        # Blend low nodes within 20 m into the shore. Preserve higher banks.
        heights[y, x] += np.maximum(0, levels[i] - heights[y, x]) * (1 - offset[bank] * 2)
    # Many islands are smaller than a DEM cell, or averaged below the fitted lake level.
    # Preserve higher ground and give each mapped island a low crown with a shared zero at its shore.
    islands = []
    for lake, shore in enumerate(shores):
        for basin in parts(shore, 'Polygon'):
            for ring in basin.interiors:
                island = Polygon(ring)
                radius = island.boundary.distance(polylabel(island, tolerance=.02))
                shoulder = island.buffer(-.38 * radius, quad_segs=3)
                crest = island.buffer(-.76 * radius, quad_segs=3)
                zones = (island.difference(shoulder), shoulder.difference(crest), crest)
                islands.append((island, levels[lake], zones))
                xs, ys = grid_bounds(island, nx, ny)
                gx, gy = np.meshgrid(xs, ys)
                inside = contains_xy(island, gx, gy)
                x, y = gx[inside], gy[inside]
                rise = np.minimum(7., .17 * meta['cell'] * distance(island.boundary, points(x, y)))
                heights[y, x] = np.maximum(heights[y, x], levels[lake] + rise)
    changed = (abs(heights - source_heights) > .001) | (water != source_water)
    nodes = [[int(y) * nx + int(x), round(float(heights[y, x]), 3), int(water[y, x])]
             for y, x in np.argwhere(changed)]
    return heights, levels, nodes, islands


def xy_rings(polygon):
    return [ring.coords[:-1] for ring in (polygon.exterior, *polygon.interiors)]


def clip_cells(meta, shores, heights, levels, islands):
    island_tree = STRtree([island for island, _, _ in islands])
    nx, ny = meta['nx'], meta['ny']
    cells = defaultdict(list)
    for lake, outline in enumerate(shores):
        for polygon in parts(outline, 'Polygon'):
            xs, ys = grid_bounds(polygon, nx - 1, ny - 1, EPSILON)
            for y in ys:
                for x in xs:
                    cells[x, y].append((lake, polygon))
    patches = []
    for (x, y), candidates in sorted(cells.items(), key=lambda entry: (entry[0][1], entry[0][0])):
        for side, corners in enumerate([[(x, y), (x + 1, y), (x, y + 1)], [(x + 1, y), (x + 1, y + 1), (x, y + 1)]]):
            triangle = Polygon(corners)
            # Include a shore lying on an original triangle edge within coordinate precision.
            intersecting = [(lake, p) for lake, p in candidates if p.distance(triangle) <= EPSILON]
            local_islands = [islands[i] for i in island_tree.query(triangle, predicate='intersects')]
            if not intersecting and not local_islands:
                continue
            key = (y * (nx - 1) + x) * 2 + side
            if intersecting and intersecting[0][1].covers(triangle):
                patches.append([key, [], [intersecting[0][0]]])
                continue
            water = []
            touched = []
            for lake, outline in intersecting:
                wet = triangle.intersection(outline)
                wet_parts = list(parts(wet, 'Polygon'))
                if wet_parts:
                    water.append([lake, [rounded_rings(p) for p in wet_parts]])
                contacts = triangle.boundary.intersection(outline.boundary)
                touched.extend(p.coords[0] for p in parts(contacts, 'Point'))
                for line in parts(contacts, 'LineString'):
                    touched.extend(line.coords)
            dry = triangle.difference(unary_union([p for _, p in intersecting]))

            def height_at(px, py):
                point = Point(px, py)
                for i, polygon in intersecting:
                    if polygon.boundary.distance(point) <= EPSILON:
                        return levels[i]
                fx, fy = px - x, py - y
                if side == 0:
                    return heights[y, x] * (1 - fx - fy) + heights[y, x + 1] * fx + heights[y + 1, x] * fy
                return heights[y + 1, x + 1] * (fx + fy - 1) + heights[y, x + 1] * (1 - fy) + heights[y + 1, x] * (1 - fx)

            def dry_ring(ring, island=None):
                vertices = []
                for a, b in zip(ring, (*ring[1:], ring[0])):
                    vertices.append(a)
                    dx, dy = b[0] - a[0], b[1] - a[1]
                    length = math.hypot(dx, dy)
                    if length < EPSILON:
                        continue
                    along = set()
                    for px, py in touched:
                        u, v = px - a[0], py - a[1]
                        t = (u * dx + v * dy) / length
                        if EPSILON < t < length - EPSILON and abs(u * dy - v * dx) < EPSILON * length:
                            along.add((t, px, py))
                    vertices.extend((px, py) for _, px, py in sorted(along))
                def vertex(px, py):
                    z = height_at(px, py)
                    if island is not None:
                        land, level, _ = island
                        z = max(z, level + min(7., .17 * meta['cell'] * land.boundary.distance(Point(px, py))))
                    return [round(px, 6), round(py, 6), round(z, 3)]
                return [vertex(px, py) for px, py in vertices]

            dry_parts = []
            for p in parts(dry, 'Polygon'):
                island = next((item for item in local_islands if item[0].covers(p.representative_point())), None)
                if island is None:
                    dry_parts.append([dry_ring(r) for r in xy_rings(p)])
                    continue
                for zone in island[2]:
                    for part in parts(p.intersection(zone), 'Polygon'):
                        dry_parts.append([dry_ring(r, island) for r in xy_rings(part)])
            patches.append([key, dry_parts, *water])
    return patches


def rounded_rings(polygon):
    return [[[round(x, 6), round(y, 6)] for x, y in ring] for ring in xy_rings(polygon)]


def bake_surface(meta, shores, clipped, levels, heights):
    # One south-up 8-bit atlas for all basins. A border of two texels protects bilinear samples.
    spacing, width, directions = 5, 1024, 128
    step = spacing / meta['cell']
    tiles, origins = [], []
    horizons = np.zeros((len(shores), directions), dtype=np.uint8)
    angle = 2 * np.pi * np.arange(directions) / directions
    reach = np.arange(40, 5001, 40)
    for i, (lake, extent) in enumerate(zip(shores, clipped)):
        left, bottom, right, top = extent.bounds
        x0, y0 = math.floor(left / step) - 2, math.floor(bottom / step) - 2
        w, h = math.ceil(right / step) - x0 + 3, math.ceil(top / step) - y0 + 3
        x, y = np.meshgrid((x0 + np.arange(w)) * step, (y0 + np.arange(h)) * step)
        signed = distance(lake.boundary, points(x, y)) * meta['cell']
        signed[~contains_xy(lake, x, y)] *= -1
        # Narrow ponds reach open-water colour sooner than wide glacial basins.
        shelf = np.clip(.65 * meta['cell'] * lake.area / lake.length, 6, 35)
        tiles.append(np.rint(np.clip(32 + 216 * signed / shelf, 0, 255)).astype(np.uint8))
        origins.append([x0, y0])
        # The reflected ridge height in each compass direction as viewed from within this lake.
        centre = extent.centroid
        if not extent.contains(centre):
            centre = extent.representative_point()
        sx = centre.x + np.sin(angle)[:, None] * reach / meta['cell']
        sy = centre.y + np.cos(angle)[:, None] * reach / meta['cell']
        elevation = map_coordinates(heights, [sy, sx], order=1, mode='constant', cval=levels[i])
        slope = np.maximum(0, np.max((elevation - levels[i]) / reach, axis=1))
        horizons[i] = np.rint(255 * slope / np.sqrt(1 + slope * slope))
    x = y = row_height = 0
    for i in sorted(range(len(tiles)), key=lambda i: -tiles[i].shape[0]):
        h, w = tiles[i].shape
        if w > width:
            raise ValueError('Lake exceeds the width of the water atlas')
        if x + w > width:
            x, y, row_height = 0, y + row_height, 0
        origins[i].extend([x, y])
        x, row_height = x + w, max(row_height, h)
    atlas = np.zeros((y + row_height, width), dtype=np.uint8)
    for tile, (_, _, x, y) in zip(tiles, origins):
        h, w = tile.shape
        atlas[y:y+h, x:x+w] = tile
    (DATA / 'lake-surface.bin').write_bytes(atlas.tobytes() + horizons.tobytes())
    return dict(size=[width, atlas.shape[0]], spacing=spacing, origins=origins, directions=directions)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--lakes', type=Path, help='Original IGM Lagos y Lagunas GeoJSON')
    parser.add_argument('--dem', type=Path, required=True, help='Original Cuenca Terrain-RGB PMTiles')
    args = parser.parse_args()
    meta = json.loads((DATA / 'terrain.json').read_text())
    nx, ny = meta['nx'], meta['ny']
    packed = np.fromfile(DATA / 'terrain.bin', dtype='<u2').reshape(ny, nx)
    if args.lakes:
        read_outlines(meta, args.lakes)
    rings = [(lake['outline'], lake.get('islands', [])) for lake in meta['lakes']]
    crop = box(0, 0, nx - 1, ny - 1)
    original_shores = [s.intersection(crop) for s in lake_polygons(rings)]
    heights, levels, nodes, islands = fit_nodes(meta, original_shores, original_grid(args.dem, meta), packed)
    rounded = rounded_shores(meta, rings, json.loads((DATA / 'field/sites.json').read_text()))
    natural = lake_polygons(rounded)
    shores = [s.intersection(crop) for s in natural]
    patches = clip_cells(meta, shores, heights, levels, islands)
    surface = bake_surface(meta, natural, shores, levels, heights)
    rounded_edges = [[i, after] for i, ((before, _), (after, _)) in enumerate(zip(rings, rounded)) if before != after]
    data = dict(grid=[nx, ny, meta['cell'], *meta['bounds']], levels=levels,
                nodes=nodes, patches=patches, surface=surface, roundedEdges=rounded_edges)
    outputs = [('shorelines.json', data)]
    if args.lakes:
        outputs.append(('terrain.json', meta))
    for name, contents in outputs:
        (DATA / name).write_text(json.dumps(contents, separators=(',', ':'), ensure_ascii=False) + '\n')
    print(f"{len(shores)} lakes, {sum(len(l.get('islands', [])) for l in meta['lakes'])} islands, "
          f"{len(rounded_edges)} rounded exteriors, {len(patches)} fitted terrain faces, {surface['size']} water atlas")


if __name__ == '__main__':
    main()
