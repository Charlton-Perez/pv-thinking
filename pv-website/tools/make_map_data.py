#!/usr/bin/env python3
"""Make js/data/real-maps.js for the "Tropopause map" tab from the public ARCO-ERA5 store.

    pip install numpy numcodecs
    python tools/make_map_data.py            # newest 72 hours, plus the October 1987 storm
    python tools/make_map_data.py --cache d  # keep downloads in folder d
    python tools/make_map_data.py --time 2026-07-15T12  # another date, for testing

The newest time is found from the store's own metadata and then checked by reading it, because the time axis
runs far past the data. Everything is computed on the 0.25 degree grid and then averaged to 1 degree.
"""
import argparse, base64, datetime as dt, gzip, json, os, sys, urllib.error, urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import numcodecs, numpy as np

STORE = 'https://storage.googleapis.com/gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3/'
LEVELS = np.array([20,30,50,70,100,125,150,175,200,225,250,300,350,400,450,500,550,600,650,700,750,775,800,825,850,875,900,925,950,975,1000], float)
THREE_D = dict(pv='potential_vorticity', t='temperature', u='u_component_of_wind', v='v_component_of_wind')
TWO_D = dict(msl='mean_sea_level_pressure', sp='surface_pressure')
SECTION = [30,50,70,100,150,200,250,300,350,400,450,500,600,700,800,850,900,950,1000]
ISENTROPES = [270,280,290,300,310,320,330,340,350,370,400,450,500]
SOUTH = 20                                    # southern edge, degrees north
CACHE = None

def raw(p):
    for k in range(4):
        try:
            with urllib.request.urlopen(STORE + p, timeout=120) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404 or k == 3: raise
        except OSError:
            if k == 3: raise
def field(name, t):
    f = CACHE and os.path.join(CACHE, f'{t:%Y%m%d%H}_{name}.npy')
    if f and os.path.exists(f): return np.load(f)
    m = json.loads(raw(name + '/.zarray')); hour = int((t - dt.datetime(1900, 1, 1)).total_seconds() // 3600)
    a = np.frombuffer(numcodecs.get_codec(m['compressor']).decode(raw(f"{name}/{hour}" + '.0' * (len(m['chunks']) - 1))), m['dtype']).reshape(m['chunks'])[0]
    a = a[..., :(90 - SOUTH) * 4 + 5, :]      # one extra degree for averaging
    if a.ndim == 3: a = a[6:]                 # 20 hPa downwards
    if not np.isfinite(a).all(): raise ValueError(f'{name} at {t} has missing values')
    if f: np.save(f, a)
    return a
def newest():
    stop = json.loads(raw('.zattrs'))['valid_time_stop_era5t']; t = dt.datetime.fromisoformat(stop) + dt.timedelta(hours=47)
    for _ in range(24 * 10):
        try: raw(f"mean_sea_level_pressure/{int((t - dt.datetime(1900, 1, 1)).total_seconds() // 3600)}.0.0"); field('potential_vorticity', t); return t
        except (urllib.error.HTTPError, ValueError): t -= dt.timedelta(hours=1)
    sys.exit('No filled time found')

def coarse(a, m):
    """Average onto every m-th point of the 0.25 degree grid, with triangular weights m points either side, ignoring missing values."""
    w = m - np.abs(np.arange(1 - m, m)); w = w / w.sum(); h = m - 1
    ok = np.isfinite(a); x = np.where(ok, a, 0.).astype('f4'); n = ok.astype('f4'); rows = (90 - SOUTH) * 4 // m + 1
    def f(b):
        b = sum(w[k] * np.roll(b, h - k, -1)[..., ::m] for k in range(len(w)))
        p = np.pad(b, [(0, 0)] * (b.ndim - 2) + [(h, h), (0, 0)], mode='edge')
        return np.stack([(p[..., r * m:r * m + len(w), :] * w[:, None]).sum(-2) for r in range(rows)], -2)
    s, n = f(x), f(n)
    return np.where(n > 0.5, s / np.maximum(n, 1e-9), np.nan)

def diagnose(t):
    with ThreadPoolExecutor(6) as e: d = dict(zip([*THREE_D, *TWO_D], e.map(lambda n: field(n, t).astype('f8'), [*THREE_D.values(), *TWO_D.values()])))
    pv = d['pv'] * 1e6; th = d['t'] * (1000 / LEVELS[:, None, None]) ** 0.2857; lp = np.log(LEVELS); sp = d['sp'] / 100
    nk = len(LEVELS); take = lambda a, k: np.take_along_axis(a, k[None], 0)[0]
    # Dynamic tropopause: going down from 70 hPa (so that tropical air at 20 to 50 hPa is not involved), the first place where PV falls below 2 PVU
    below = (pv < 2) & (LEVELS >= 70)[:, None, None]; k = np.where(below.any(0), below.argmax(0), nk - 1); k1 = np.maximum(k, 1)
    a, b = take(pv, k1 - 1), take(pv, k1); w = np.clip((a - 2) / np.where(a == b, 1, a - b), 0, 1)
    out = {}; at = lambda q: take(q, k1 - 1) * (1 - w) + take(q, k1) * w
    top = k == 3                              # tropical air whose tropopause is above 70 hPa
    out['tp'] = np.minimum(np.where(top, 400, at(th)), 400)
    out['ptp'] = np.where(top, 70, np.exp(at(np.broadcast_to(lp[:, None, None], pv.shape))))
    out['u'], out['v'] = at(d['u']), at(d['v'])
    # PV on potential temperature surfaces: highest crossing, going down
    iso = dict(ipv=[], ip=[], iu=[], iv=[])
    for T in ISENTROPES:
        q = th < T; k = np.where(q.any(0), q.argmax(0), nk); hit = (k > 0) & (k < nk); k1 = np.clip(k, 1, nk - 1)
        a, b = take(th, k1 - 1), take(th, k1); w = np.clip((a - T) / np.where(a == b, 1, a - b), 0, 1); on = lambda f: take(f, k1 - 1) * (1 - w) + take(f, k1) * w
        p = np.exp(lp[k1 - 1] * (1 - w) + lp[k1] * w); hit &= p < sp
        for n, f in dict(ipv=on(pv), ip=p, iu=on(d['u']), iv=on(d['v'])).items(): iso[n].append(np.where(hit, f, np.nan))
    out.update({n: np.array(f) for n, f in iso.items()})
    j = list(LEVELS).index(850); out['th850'] = np.where(sp > 850, th[j], np.nan)
    s = (LEVELS >= 700) & (LEVELS <= 900); L = LEVELS[s]; dp = np.gradient(L)[:, None, None]
    ok = L[:, None, None] < sp; out['low'] = np.where(sp > 850, (pv[s] * dp * ok).sum(0) / np.maximum((dp * ok).sum(0), 1), np.nan)
    out['msl'] = d['msl'] / 100
    j = [list(LEVELS).index(p) for p in SECTION]; air = np.array(SECTION)[:, None, None] < sp
    out['xpv'], out['xth'] = np.where(air, pv[j], np.nan), np.where(air, th[j], np.nan)
    return {k: coarse(v, GRID.get(k, 4)) for k, v in out.items()}

# Spacing in quarter degrees (1 degree unless listed), and the precision kept
GRID = dict(u=12, v=12, iu=12, iv=12, ip=12, xpv=6, xth=6)
STEP = dict(tp=.5, ptp=4, u=1, v=1, th850=.5, low=.05, msl=.2, xth=1, iu=1, iv=1, ip=2)
# PV spans 0 to 100 PVU, so it is stored as asinh(PV) / 0.04: steps of about 0.04 PVU near zero and 4% when large
ASINH = dict(ipv=.04, xpv=.05)
def pack(name, a):
    """16-bit integers, differenced along longitude, bytes shuffled, gzipped, base64. -32768 is missing."""
    if name in ASINH: a = np.arcsinh(a)
    q = np.where(np.isfinite(a), np.round(np.nan_to_num(a) / (ASINH.get(name) or STEP[name])), -32768).astype('<i2')
    q = np.concatenate([q[..., :1], q[..., 1:] - q[..., :-1]], -1).astype('<i2')          # wraps modulo 65536
    b = np.frombuffer(q.tobytes(), 'u1').reshape(-1, 2).T.tobytes()
    return base64.b64encode(gzip.compress(b, 9, mtime=0)).decode()

def main():
    global CACHE
    ap = argparse.ArgumentParser(); ap.add_argument('--cache'); ap.add_argument('--time', help='use this hour instead of the newest, e.g. 2026-07-15T12'); ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '../js/data/real-maps.js')); o = ap.parse_args()
    CACHE = o.cache; CACHE and os.makedirs(CACHE, exist_ok=True)
    t1 = dt.datetime.fromisoformat(o.time) if o.time else newest(); print('latest map', t1)
    cases = [('latest', [t1 - dt.timedelta(hours=12 * k) for k in (6, 4, 2, 0)]), ('oct1987', [dt.datetime(1987, 10, 14, 12) + dt.timedelta(hours=12 * k) for k in range(4)])]
    with ProcessPoolExecutor(2) as ex: done = dict(zip([t for _, ts in cases for t in ts], ex.map(diagnose, [t for _, ts in cases for t in ts])))
    size = {}; js = dict(made=f'{dt.datetime.now(dt.timezone.utc):%Y-%m-%dT%H:%MZ}', south=SOUTH, step=STEP, asinh=ASINH, grid=GRID, isobars=SECTION, isentropes=ISENTROPES, cases={})
    for name, ts in cases:
        js['cases'][name] = []
        m = done[ts[-1]]['msl'][25:56]; m = np.roll(m, 80, -1)[:, :101]; j, i = np.unravel_index(m.argmin(), m.shape)
        js.setdefault('mark', {})[name] = [int(i) - 80, 65 - int(j)]           # deepest low at 35-65N, 80W-20E, on the last map
        for t in ts:
            f = {k: pack(k, a) for k, a in done[t].items()}
            for k in f: size[k] = size.get(k, 0) + len(f[k])
            js['cases'][name].append(dict(time=f'{t:%Y-%m-%dT%H}:00Z', f=f))
    os.makedirs(os.path.dirname(o.out), exist_ok=True)
    head = '/* Contains modified Copernicus Climate Change Service information, from ERA5 hourly data (Hersbach et al. 2020)\n   read from the ARCO-ERA5 store (Carver and Merose 2023). CC BY 4.0. Made by tools/make_map_data.py; do not edit. */\n'
    open(o.out, 'w').write(head + 'window.PVRealMaps=' + json.dumps(js, separators=(',', ':')) + ";\nif(window.dispatchEvent&&window.Event)dispatchEvent(new Event('pvrealmaps'));\n")
    print({k: v // 1000 for k, v in size.items()}, 'kB'); print(o.out, os.path.getsize(o.out) // 1000, 'kB')
if __name__ == '__main__': main()
