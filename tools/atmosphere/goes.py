"""Crop NOAA GOES-East products at the Toreadora model origin. Python 3.9+."""
import argparse
import io
from pathlib import Path
import re
import xml.etree.ElementTree as ET

import h5py
import numpy as np
import requests
from pyproj import Proj
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BUCKET = 'https://noaa-goes19.s3.amazonaws.com/'
# Centre of the archive and graph, in metres east and south of Cajas' origin.
CENTER = (2880, -2260)
SIDE = 200
STEP = 500
PRODUCTS = {'mask': ('ACMF', 'ACM'), 'height': ('ACHA2KMF', 'HT'),
            'visible': ('CMIPF', 'CMI'), 'infrared': ('CMIPF', 'CMI'),
            'depth': ('CODF', 'COD'), 'temperature': ('ACHTF', 'TEMP')}
session = requests.Session()
session.mount('https://', HTTPAdapter(max_retries=Retry(total=3,backoff_factor=.5,
    status_forcelist=[429,500,502,503,504])))


def find_scan(cache, stamp, field):
    if not re.fullmatch(r'20\d{9}', stamp):
        raise ValueError('Use year, day of year, UTC hour and minute (e.g. 20252441200)')
    year, doy, hh = stamp[:4], stamp[4:7], stamp[7:9]
    product = 'ABI-L2-' + PRODUCTS[field][0]
    prefix = f'{product}/{year}/{doy}/{hh}/OR_{product}-M6'
    band = {'visible': 'C02', 'infrared': 'C13'}.get(field,'')
    prefix += band + '_G19_s' + stamp
    listing = cache / (field + '-' + stamp + '.xml')
    # A recent product may still be processing. Never pin an empty result.
    files = ET.fromstring(listing.read_bytes()).findall('.//{*}Contents') if listing.exists() else []
    if not files:
        r = session.get(BUCKET, params={'list-type':2,'prefix':prefix,'max-keys':5}, timeout=35)
        r.raise_for_status()
        files = ET.fromstring(r.content).findall('.//{*}Contents')
        if not files:
            raise ValueError('No NOAA scan for '+prefix)
        listing.write_bytes(r.content)
    obj = files[-1]
    key = obj.findtext('{*}Key')
    if not key.startswith(prefix) or not re.fullmatch(r'[a-zA-Z0-9_/-]+\.nc',key):
        raise ValueError('Unexpected NOAA archive key '+key)
    return key, int(obj.findtext('{*}Size'))


class RangeFile(io.RawIOBase):
    """Read just the NetCDF metadata and compressed chunks touching the study area."""
    block = 131072
    def __init__(self, cache, key, size):
        self.pos, self.size, self.url = 0, size, BUCKET+key
        self.folder = cache / (Path(key).name+'.parts')
        self.folder.mkdir(exist_ok=True)
        self.transferred = 0

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        self.pos = [0,self.pos,self.size][whence] + offset
        return self.pos

    def readinto(self,b):
        view = memoryview(b).cast('B')
        count = 0
        while count < len(view) and self.pos < self.size:
            start = (self.pos//self.block)*self.block
            end = min(self.size,start+self.block)-1
            path = self.folder / str(start)
            if not path.exists() or path.stat().st_size != end-start+1:
                r = session.get(self.url,headers={'Range':f'bytes={start}-{end}'},timeout=50)
                r.raise_for_status()
                if (r.status_code != 206 or len(r.content)!=end-start+1 or
                        r.headers.get('Content-Range') != f'bytes {start}-{end}/{self.size}'):
                    raise IOError('Invalid byte range from NOAA')
                self.transferred += len(r.content)
                path.write_bytes(r.content)
            n = min(len(view)-count,end+1-self.pos)
            with path.open('rb') as f:
                f.seek(self.pos-start)
                if f.readinto(view[count:count+n])!=n:
                    raise IOError('Truncated block')
            count += n
            self.pos += n
        return count


def grid():
    # Same equirectangular registration as world.js, including the half-cell
    # offset of the texture's texels. Row 0 faces north, +z runs south.
    axis = (np.arange(SIDE) + .5 - SIDE/2)*STEP
    lon = -79.34 + (10000+axis+CENTER[0])/111187.1
    lat = -2.89 + (9940-axis-CENTER[1])/110574
    return np.meshgrid(lon,lat)


def number(ds, attr, default=None):
    return float(np.asarray(ds.attrs.get(attr,default)).item())


def unpack(ds, raw):
    return raw.astype('f8')*number(ds,'scale_factor',1)+number(ds,'add_offset',0)


def crop(abi, field):
    g = abi['goes_imager_projection']
    height = number(g,'perspective_point_height')
    geos = Proj(proj='geos', h=height, lon_0=number(g,'longitude_of_projection_origin'),
                a=number(g,'semi_major_axis'), b=number(g,'semi_minor_axis'),
                sweep=g.attrs['sweep_angle_axis'].decode())
    x,y = geos(*grid())
    def indices(ds,coord):
        axis = unpack(ds, ds[:])
        return np.rint((coord/height-axis[0])/(axis[1]-axis[0])).astype(int)
    i,j = indices(abi['x'],x),indices(abi['y'],y)
    ds = abi[PRODUCTS[field][1]]
    if i.min()<0 or j.min()<0 or i.max()>=ds.shape[1] or j.max()>=ds.shape[0]:
        raise ValueError('Outside satellite grid')
    def region(v):
        return v[j.min():j.max()+1,i.min():i.max()+1][j-j.min(),i-i.min()]
    data,q = region(ds),region(abi['DQF'])
    valid = (data != number(ds,'_FillValue')) & (q==0)
    if field=='depth':
        valid = (data!=number(ds,'_FillValue')) & (q!=65535) & ((q&4)==0)
    if 'valid_range' in ds.attrs:
        lo,hi = ds.attrs['valid_range']
        valid &= (lo<=data)&(data<=hi)
    values = np.where(valid,unpack(ds,data),np.nan).astype('f4')
    return values, (i.max()-i.min()+1,j.max()-j.min()+1)


def fetch(cache,stamp,field):
    cache.mkdir(parents=True,exist_ok=True)
    out = cache / (field+'-'+stamp+'.npz')
    if not out.exists():
        key,size = find_scan(cache,stamp,field)
        local = cache / Path(key).name
        source = local if local.exists() else RangeFile(cache,key,size)
        with h5py.File(source,'r') as abi:
            data,shape = crop(abi,field)
            start,end = [abi.attrs['time_coverage_'+t].decode() for t in ('start','end')]
            if abi.attrs['platform_ID'].decode()!='G19':
                raise ValueError('Not a GOES-19 observation')
            np.savez_compressed(out, data=data,key=key,start=start,end=end,shape=shape)
    with np.load(out) as f:
        return {k: f[k].item() if not f[k].shape else f[k] for k in f.files}


def inspect(task):
    cache, stamp, field = task
    try:
        result = fetch(cache,stamp,field)
        data = result['data']
        def summary(a):
            valid = a[np.isfinite(a)]
            if not len(valid):
                return 'none'
            q = np.percentile(valid,[10,50,90])
            return f'{len(valid)/a.size:4.0%} ' + ' '.join(f'{v:.3f}' if field=='visible' else f'{v:.0f}' for v in q)
        print(stamp,field,result['shape'],summary(data), 'central 20 km',summary(data[80:120,80:120]),
              'west',summary(data[80:120,60:90]),flush=True)
        return True
    except Exception as ex:
        print(stamp,field,repr(ex),flush=True)
        return False


if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('cache',type=Path)
    p.add_argument('stamps',nargs='+')
    p.add_argument('--fields',nargs='+',choices=PRODUCTS,default=['height'])
    args = p.parse_args()
    with ProcessPoolExecutor(max_workers=4) as pool:
        ok = list(pool.map(inspect,[(args.cache,s,f) for s in args.stamps for f in args.fields]))
    if not all(ok):
        raise SystemExit(1)
