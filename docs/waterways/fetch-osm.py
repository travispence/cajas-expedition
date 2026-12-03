"""Fetch public map tiles around the playable DEM. Keep waterway tags and geometry only."""
import hashlib
import json
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

out = Path(__file__).with_name('osm-waterways.json')
ways, receipts = {}, []
with tempfile.TemporaryDirectory() as cache:
    for i in range(4):
        for j in range(4):
            west, south = -79.35 + .05*i, -2.90 + .05*j
            bbox = ','.join(f'{v:.4f}' for v in (west, south, west+.05, south+.05))
            url = 'https://api.openstreetmap.org/api/0.6/map.json?bbox=' + bbox
            tile = Path(cache) / f'{i}-{j}.json'
            subprocess.run(['curl', '-fsSL', '--retry', '2', '--max-time', '90', url, '-o', str(tile)], check=True)
            raw = tile.read_bytes()
            elements = json.loads(raw)['elements']
            nodes = {e['id']: [e['lon'], e['lat']] for e in elements if e['type'] == 'node'}
            for e in elements:
                if e['type'] != 'way' or 'waterway' not in e.get('tags', {}):
                    continue
                way = {k:e[k] for k in ('id','version','timestamp','nodes','tags')}
                way['coords'] = [nodes[n] for n in e['nodes']]
                if way['id'] in ways and ways[way['id']] != way:
                    sys.exit(f"Way {way['id']} changed during acquisition. Retry.")
                ways[way['id']] = way
            receipts.append({'url':url,'sha256':hashlib.sha256(raw).hexdigest()})
            print(bbox,len(ways),flush=True)
snapshot = {'attribution':'© OpenStreetMap contributors', 'license':'https://www.openstreetmap.org/copyright',
            'retrieved':datetime.now(timezone.utc).isoformat(), 'tiles':receipts,'ways':sorted(ways.values(),key=lambda w:w['id'])}
out.write_text(json.dumps(snapshot,ensure_ascii=False,separators=(',',':'))+'\n')
