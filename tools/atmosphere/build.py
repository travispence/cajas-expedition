"""Create self-contained, timestamped satellite replays for Cajas Expedition."""
import argparse
import json
import struct
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.signal import correlate

from goes import CENTER, SIDE, STEP, fetch

ROOT = Path(__file__).resolve().parents[2]
REPLAYS = dict(morning='20252431500', inversion='20252211330', ridge='20252441330',
               storm='20252752030', sunset='20252212250')
FIELDS = ('mask', 'height', 'visible', 'infrared', 'depth')
STAMP = '%Y%j%H%M'


def motion(a, b):
    """Estimate one translation over the inner 70 km, allowing ±12 km."""
    def contrast(field):
        grid = np.nan_to_num(field, nan=float(np.nanmedian(field)))
        return gaussian_filter(grid,1.6) - gaussian_filter(grid,9)
    if all(np.isfinite(f['visible']).mean()>.9 and np.nanmedian(f['visible'])>.018 for f in (a,b)):
        channel = 'visible'
    else:
        channel = 'infrared'
    first = contrast(a[channel])[30:-30,30:-30]
    second = contrast(b[channel])[6:-6,6:-6]
    energy = correlate(second**2,np.ones_like(first),mode='valid') * (first**2).sum()
    scores = correlate(second,first,mode='valid')/np.sqrt(np.maximum(1e-12,energy))
    z,x = np.unravel_index(scores.argmax(),scores.shape)
    score = float(scores[z,x])
    if score<.3 or max(abs(x-24),abs(z-24))>=24:
        return dict(dx=0,dz=0,correlation=round(score,3),field=channel,rejected=True)
    return dict(dx=int(x-24)*STEP,dz=int(z-24)*STEP,correlation=round(score,3),field=channel)


def encode(fields):
    # 255 is unavailable, including DQF rejections. Save numeric channels,
    # keeping the satellite comparison independent of any artistic mapping.
    arrays = [fields['mask'], fields['height']/80,
              np.sqrt(np.maximum(fields['visible'],0)/1.6)*254,
              (fields['infrared']-150)/.8, np.log1p(fields['depth'])*49]
    data = np.stack(arrays,axis=-1)
    return np.where(np.isfinite(data),np.clip(np.rint(data),0,254),255).astype('u1').tobytes()


def observation(cache, stamp, night):
    fields = {}
    keys = {}
    for field in FIELDS:
        if night and field=='visible':
            fields[field] = np.full((SIDE,SIDE),np.nan,dtype='f4')
            continue
        item = fetch(cache,stamp,field)
        if field=='mask':
            start,end = item['start'],item['end']
        if abs((parse(item['start'])-parse(start)).total_seconds())>2:
            raise ValueError('Mismatched ABI product times')
        keys[field] = item['key']
        fields[field] = item['data']
    if any(np.isfinite(fields[k]).mean()<.85 for k in ['mask','infrared']):
        raise ValueError('Insufficient quality at '+stamp)
    time = parse(start) + (parse(end)-parse(start))/2
    mask = fields['mask'][80:120,80:120]
    if np.isfinite(mask).mean() < .85:
        raise ValueError('Insufficient mask data over Toreadora at '+stamp)
    tops = fields['height'][80:120,80:120]
    tops = tops[(mask>=2)&np.isfinite(tops)]
    meta = dict(start=start,end=end,midpoint=time.isoformat(timespec='seconds'),
                cloudPercent=round(100*float((mask>=2).sum())/np.isfinite(mask).sum()),
                medianTop=round(float(np.median(tops))) if tops.size else None,
                valid={k:round(float(np.isfinite(v).mean()),4) for k,v in fields.items()},keys=keys)
    return fields,meta


def parse(iso):
    return datetime.strptime(iso,'%Y-%m-%dT%H:%M:%S.%fZ').replace(tzinfo=timezone.utc)


def build(cache, out, name, center):
    times = [center + timedelta(minutes=m) for m in (-10,0,10)]
    if name!='recent':
        results = [observation(cache,t.strftime(STAMP),False) for t in times]
    else:
        # Skip visible imagery overnight in mainland Ecuador (UTC−5).
        with ProcessPoolExecutor(max_workers=3) as pool:
            scans = [pool.submit(observation,cache,t.strftime(STAMP),t.hour<11) for t in times]
            results = [s.result() for s in scans]
    fields,frames = zip(*results)
    shifts = [motion(a,b) for a,b in zip(fields,fields[1:])]
    record = dict(format='Cajas ABI 1',name=name,center=CENTER,side=SIDE,step=STEP,frames=frames,shifts=shifts)
    header = json.dumps(record,separators=(',',':'),allow_nan=False).encode()
    data = struct.pack('<I',len(header))+header+b''.join(map(encode,fields))
    out.mkdir(parents=True,exist_ok=True)
    tmp = out/(name+'.bin.partial')
    tmp.write_bytes(data)
    tmp.replace(out/(name+'.bin'))
    print(name,frames[-1]['midpoint'],len(data),'bytes',[(f['cloudPercent'],f['medianTop']) for f in frames],shifts,flush=True)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('cache',type=Path)
    p.add_argument('--recent',action='store_true',help='Update only the local Taller observation')
    p.add_argument('--output',type=Path)
    args = p.parse_args()
    if args.recent:
        out = args.output or ROOT.parent/'taller-del-paramo/output/atmosphere'
        now = datetime.now(timezone.utc)-timedelta(minutes=18)
        latest = now.replace(minute=(now.minute//10)*10,second=0,microsecond=0)
        for attempt in range(4):
            try:
                build(args.cache,out,'recent',latest-timedelta(minutes=10*(attempt+1)))
                break
            except ValueError as error:
                if attempt==3:
                    raise
                print(error, flush=True)
    else:
        for name,stamp in REPLAYS.items():
            build(args.cache,args.output or ROOT/'experiments/flight/data/atmosphere',name,
                  datetime.strptime(stamp,STAMP).replace(tzinfo=timezone.utc))
