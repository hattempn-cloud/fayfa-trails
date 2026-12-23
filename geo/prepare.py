"""Build the compact Fayfa geodata pack used by the open world.

  python geo/prepare.py --osm geo/osm_features.geojson --cache DIR

Sources (all openly licensed, see assets/ACKNOWLEDGMENTS.md):
  Copernicus DEM GLO-30, Sentinel-2 L2A (COGs on AWS), ESA WorldCover 2021
  and an OpenStreetMap extract. Needs numpy, scipy, pillow and rasterio.
Outputs: assets/world/fayfa.bin, core.webp, outer.webp
"""
import argparse, collections, gzip, json, math, os, struct
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
# Local tangent frame: metres east, metres south, height above the geoid.
LAT0, LON0 = 17.2605, 43.1045
A, F = 6378137.0, 1 / 298.257223563
E2 = F * (2 - F)
_s = math.sin(math.radians(LAT0))
KX = A / math.sqrt(1 - E2 * _s * _s) * math.cos(math.radians(LAT0)) * math.pi / 180
KZ = A * (1 - E2) / (1 - E2 * _s * _s) ** 1.5 * math.pi / 180
HALF_X, HALF_Z = 2400, 2500          # playable core
INNER, INNER_STEP = 2760, 15         # DEM lattice around the core
OUTER, OUTER_STEP = 18000, 60        # surrounding ranges
PIX = 10                             # imagery lattice

S2 = '/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/38/Q/KE/'
SCENES = ['2023/5/S2A_38QKE_20230515_0_L2A/', '2025/10/S2A_38QKE_20251023_0_L2A/',
          '2026/5/S2C_38QKE_20260519_0_L2A/', '2025/4/S2B_38QKE_20250429_0_L2A/',
          '2023/8/S2A_38QKE_20230823_0_L2A/', '2026/5/S2B_38QKE_20260524_0_L2A/',
          '2026/5/S2A_38QKE_20260521_0_L2A/', '2025/5/S2C_38QKE_20250514_0_L2A/',
          '2025/5/S2A_38QKE_20250516_0_L2A/', '2025/10/S2C_38QKE_20251021_0_L2A/']
GREEN = [0, 4, 6]                    # after the spring and summer rains
SUN = {0: (67, 86), 4: (64, 90), 6: (67, 83)}  # approximate elevation, azimuth
COP = '/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N17_00_E0%d_00_DEM/Copernicus_DSM_COG_10_N17_00_E0%d_00_DEM.tif'
WORLDCOVER = '/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N15E042_Map.tif'


def local(lon, lat):
    return (lon - LON0) * KX, (LAT0 - lat) * KZ


def warp(paths, half, res, bands=1, rs='bilinear', nodes=False):
    import rasterio
    from rasterio.transform import from_origin
    from rasterio.warp import Resampling, reproject
    n = round(2 * half / res) + nodes
    edge = half + (res / 2 if nodes else 0)
    t = from_origin(LON0 - edge / KX, LAT0 + edge / KZ, res / KX, res / KZ)
    out = np.full((bands, n, n), np.nan, np.float32)
    for p in paths:
        with rasterio.open(p) as src:
            for b in range(bands):
                o = np.full((n, n), np.nan, np.float32)
                reproject(rasterio.band(src, b + 1), o, dst_transform=t, dst_crs='EPSG:4326',
                          resampling=Resampling[rs], dst_nodata=np.nan)
                out[b] = np.where(np.isnan(out[b]), o, out[b])
    return out


def cached(folder, name, make):
    p = Path(folder) / (name + '.npy')
    if not p.exists():
        np.save(p, make())
    return np.load(p)


def rasters(cache):
    os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
    many = lambda f, items: np.stack(list(ThreadPoolExecutor(10).map(f, items)))
    dem = [COP % (43, 43), COP % (42, 42)]
    return dict(
        inner=cached(cache, 'v2_inner', lambda: warp(dem[:1], INNER, INNER_STEP, rs='cubic_spline', nodes=True)[0]),
        outer=cached(cache, 'v2_outer', lambda: warp(dem, OUTER, OUTER_STEP, rs='average', nodes=True)[0]),
        cover=cached(cache, 'v2_cover', lambda: warp([WORLDCOVER], INNER, PIX, rs='nearest')[0]),
        rgb=cached(cache, 'v2_rgb', lambda: many(lambda s: warp([S2 + s + 'TCI.tif'], INNER, PIX, 3), SCENES)),
        red=cached(cache, 'v2_red', lambda: many(lambda i: warp([S2 + SCENES[i] + 'B04.tif'], INNER, PIX)[0], GREEN)),
        nir=cached(cache, 'v2_nir', lambda: many(lambda i: warp([S2 + SCENES[i] + 'B08.tif'], INNER, PIX)[0], GREEN)),
        far=cached(cache, 'v2_far', lambda: many(lambda i: warp([S2 + SCENES[i] + 'TCI.tif'], OUTER, OUTER_STEP, 3, 'average'), GREEN)))


def fill(img, bad, sigma):
    w = nd.gaussian_filter((~bad).astype(np.float32), sigma) + 1e-6
    return np.where(bad, nd.gaussian_filter(np.where(bad, 0, img), sigma) / w, img)


def delight(rgb, dem, step, sun, amount=0.85):
    """Divide out most of the terrain shading left in the imagery."""
    gz, gx = np.gradient(dem, step)
    el, az = map(math.radians, sun)
    L = np.array([math.cos(el) * math.sin(az), math.sin(el), -math.cos(el) * math.cos(az)])
    n = np.sqrt(gx * gx + gz * gz + 1)
    cosi = np.clip((-gx * L[0] + L[1] - gz * L[2]) / n, 0.15, 1)
    lum = rgb.mean(0)
    c = np.polyfit(cosi.ravel(), lum.ravel(), 1)
    fit = np.maximum(np.polyval(c, cosi), lum.mean() * 0.4)
    return rgb * (1 + amount * (lum.mean() / fit - 1))


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x < 0.0031308, 12.92 * x, 1.055 * x ** (1 / 2.4) - 0.055)


def grid_at(img, x, z, half, res, off=0.5):
    return nd.map_coordinates(img, [(np.asarray(z) + half) / res - off, (np.asarray(x) + half) / res - off], order=1, mode='nearest')


# --- roads ---------------------------------------------------------------
CLASSES = ['secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service', 'track']
WIDTH = [7.2, 6.2, 5.2, 5.0, 4.4, 4.2, 3.4]


def dist(P):
    return sum(math.dist(a, b) for a, b in zip(P, P[1:]))


def soften(P, step=5.0):
    """Round the digitised corners, then resample. End points stay fixed."""
    P = [np.array(p) for p in P]
    for _ in range(3):
        if len(P) < 3:
            break
        Q = [P[0]]
        for a, b in zip(P, P[1:]):
            L = np.linalg.norm(b - a)
            k = min(0.25, 6.0 / max(L, 1e-6))
            Q += [a + (b - a) * k, b - (b - a) * k]
        Q.append(P[-1])
        Q[1], Q[-2] = (Q[1] if len(Q) > 4 else Q[1]), Q[-2]
        P = Q
    s = np.r_[0, np.cumsum([np.linalg.norm(b - a) for a, b in zip(P, P[1:])])]
    n = max(1, round(s[-1] / step))
    t = np.linspace(0, s[-1], n + 1)
    P = np.array(P)
    return np.stack([np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])], 1)


def roads(osm):
    X, Z = HALF_X - 15, HALF_Z - 15
    inside = lambda p: abs(p[0]) <= X and abs(p[1]) <= Z

    def cut(a, b):
        t = 1.0
        for k, L in ((0, X), (1, Z)):
            if abs(b[k]) > L:
                t = min(t, ((L if b[k] > 0 else -L) - a[k]) / (b[k] - a[k]))
        return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t

    runs, exits = [], 0
    for f in osm['features']:
        t, g = f['properties'], f['geometry']
        if t.get('highway') not in CLASSES or g['type'] != 'LineString':
            continue
        meta = (CLASSES.index(t['highway']), t.get('name:ar') or t.get('name') or '')
        pts = [((round(c[0] * 1e7), round(c[1] * 1e7)), local(*c)) for c in g['coordinates']]
        run = []
        for i, (k, p) in enumerate(pts):
            if inside(p):
                if not run and i and not inside(pts[i - 1][1]):
                    exits += 1
                    run.append((('x', exits), cut(p, pts[i - 1][1])))
                run.append((k, p))
            elif run:
                exits += 1
                run.append((('x', exits), cut(run[-1][1], p)))
                runs.append((meta, run))
                run = []
        if len(run) > 1:
            runs.append((meta, run))
    use = collections.Counter()
    for _, r in runs:
        for i, (k, _p) in enumerate(r):
            use[k] += 2 if i in (0, len(r) - 1) else 1
    edges = []
    for meta, r in runs:
        s = 0
        for i in range(1, len(r)):
            if use[r[i][0]] > 1 or i == len(r) - 1:
                edges.append([*meta, r[s][0], r[i][0], [p for _k, p in r[s:i + 1]]])
                s = i
    parent = {}

    def find(a):
        parent.setdefault(a, a)
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for e in edges:
        parent[find(e[2])] = find(e[3])
    size = collections.Counter()
    for e in edges:
        size[find(e[2])] += dist(e[4])
    root, km = size.most_common(1)[0]
    total = sum(size.values())
    keep = [e for e in edges if find(e[2]) == root and dist(e[4]) > 0.5]
    ids, names, out = {}, [''], []
    for c, name, a, b, P in keep:
        if name not in names:
            names.append(name)
        for k in (a, b):
            ids.setdefault(k, len(ids))
        Q = np.round(soften(P) * 10).astype(int)
        out.append([c, names.index(name), ids[a], ids[b], Q[0].tolist() + np.diff(Q, axis=0).ravel().tolist()])
    ends = [ids[k] for k in ids if k[0] == 'x']
    print(f'roads: {len(out)} edges, {km / 1000:.1f} km connected of {total / 1000:.1f} km mapped, {len(ids)} nodes, {len(ends)} exits')
    return dict(classes=CLASSES, width=WIDTH, names=names, edges=out, nodes=len(ids), exits=ends)


def road_points(r):
    P, W = [], []
    for c, _n, _a, _b, q in r['edges']:
        x = np.cumsum(np.array(q).reshape(-1, 2), 0) / 10
        P.append(x)
        W += [WIDTH[c] / 2] * len(x)
    return np.concatenate(P), np.array(W)


# --- homes ---------------------------------------------------------------
def rooftops(rgb):
    """Persistent white pixels against the slope, picked one roof at a time."""
    w = rgb.min(1)
    w = w / np.nanpercentile(w, 99.7, axis=(1, 2))[:, None, None] * 200
    med = np.nan_to_num(np.nanmedian(w, 0))
    bg = nd.median_filter(med, size=9)
    bg = np.minimum(bg, nd.gaussian_filter(bg, 6) + 8)
    excess = np.maximum(med - bg, 0)
    psf = np.zeros((5, 5))
    psf[2, 2] = 1
    psf = nd.gaussian_filter(psf, 0.62)
    psf /= psf.max()
    left, n, found = excess.copy(), excess.shape[0], []
    for _ in range(20000):
        j, i = divmod(int(left.argmax()), n)
        v = left[j, i]
        if v < 26:
            break
        if 3 <= i < n - 3 and 3 <= j < n - 3:
            p = np.maximum(left[j - 1:j + 2, i - 1:i + 2], 0)
            s = p.sum()
            dz, dx = (p * np.array([[-1], [0], [1]])).sum() / s, (p * np.array([[-1, 0, 1]])).sum() / s
            found.append((i + 0.5 + dx * 0.7, j + 0.5 + dz * 0.7, min(v, 120)))
            left[j - 2:j + 3, i - 2:i + 3] -= psf * v * 0.92
        left[j, i] = 0
    P = np.array(found)
    P[:, :2] = P[:, :2] * PIX - INNER
    return P, excess


def homes(cand, dem, road_xy, road_hw, osm, reserved):
    """Thin the detections, keep the carriageway clear and face the slope."""
    rng = np.random.default_rng(1398)
    tree = cKDTree(road_xy)
    gz, gx = np.gradient(nd.gaussian_filter(dem, 1.2), INNER_STEP)
    fixed = []
    for f in osm['features']:
        t, g = f['properties'], f['geometry']
        if 'building' in t and g['type'] == 'Polygon':
            P = np.array([local(*c) for c in g['coordinates'][0][:-1]])
            c = P.mean(0)
            e = np.roll(P, -1, 0) - P
            k = np.hypot(*e.T).argmax()
            u = e[k] / np.hypot(*e[k])
            v = np.array([-u[1], u[0]])
            w, d = np.ptp(P @ u), np.ptp(P @ v)
            c = u * (P @ u).min() + u * w / 2 + v * (P @ v).min() + v * d / 2
            lv = int(t.get('building:levels', 0)) or (2 if t['building'] == 'school' else 3)
            fixed.append((*c, math.atan2(-u[1], u[0]), w, d, lv, 1))
    out, taken = [], []
    for x, z, yaw, w, d, lv, src in fixed:
        if abs(x) < HALF_X - 40 and abs(z) < HALF_Z - 40:
            out.append((x, z, yaw, min(w, 25), min(d, 25), lv, src))
            taken.append((x, z, max(w, d) * 0.55))
    for x, z, v in cand:
        if abs(x) > HALF_X - 40 or abs(z) > HALF_Z - 40:
            continue
        s = 0.55 + v / 130 + rng.normal(0, 0.1)
        w = float(np.clip(8.4 + 5.4 * s + rng.normal(0, 1.2), 8, 19))
        d = float(np.clip(7.4 + 3.3 * s + rng.normal(0, 0.9), 7, 14))
        r = math.hypot(w, d) / 2
        if any(math.hypot(x - a, z - b) < q + r * 0.75 for a, b, q in reserved):
            continue
        ix, iz = (x + INNER) / INNER_STEP, (z + INNER) / INNER_STEP
        sx, sz = (nd.map_coordinates(g, [[iz], [ix]], order=1)[0] for g in (gx, gz))
        slope = math.hypot(sx, sz)
        if slope > 1.15:
            continue
        yaw = math.atan2(sx, sz)     # long side along the contour, front facing downhill
        k = tree.query_ball_point((x, z), 34)
        if k:
            dd = np.hypot(*(road_xy[k] - (x, z)).T)
            j = k[int(dd.argmin())]
            a, b = road_xy[max(j - 1, 0)], road_xy[min(j + 1, len(road_xy) - 1)]
            t = b - a
            if 0.5 < np.hypot(*t) < 20 and dd.min() < 24:
                along = math.atan2(-t[1], t[0])
                turn = (along - yaw + math.pi / 2) % math.pi - math.pi / 2
                yaw += turn * (1 if abs(turn) < 0.9 else 0)
            for _ in range(8):
                near = tree.query_ball_point((x, z), 22)
                if not near:
                    break
                v2 = np.array((x, z)) - road_xy[near]
                L = np.hypot(*v2.T)
                gap = L - road_hw[near] - (d / 2 + 1.7)
                m = int(gap.argmin())
                if gap[m] >= 0:
                    break
                x, z = np.array((x, z)) + v2[m] / max(L[m], 0.01) * (-gap[m] + 0.15)
            else:
                continue
            near = tree.query_ball_point((x, z), 24)
            c, s_ = math.cos(yaw), math.sin(yaw)
            q = road_xy[near] - (x, z)
            lx, lz = q[:, 0] * c - q[:, 1] * s_, q[:, 0] * s_ + q[:, 1] * c
            hit = np.hypot(np.maximum(np.abs(lx) - w / 2, 0), np.maximum(np.abs(lz) - d / 2, 0)) < road_hw[near] + 0.7
            if hit.any():
                continue
        if any((x - a) ** 2 + (z - b) ** 2 < (q + r * 0.86) ** 2 for a, b, q in taken[-900:]) or \
           any((x - a) ** 2 + (z - b) ** 2 < (q + r * 0.86) ** 2 for a, b, q in taken[:-900]):
            continue
        lv = int(np.clip(round(0.9 + v / 62 + rng.normal(0, 0.75)), 1, 5))
        out.append((x, z, yaw, w, d, lv, 0))
        taken.append((x, z, r * 0.86))
    H = np.array(out)
    print(f'homes: {len(H)} ({int(H[:, 6].sum())} mapped footprints, the rest inferred from Sentinel-2)')
    return H


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--osm', required=True)
    ap.add_argument('--cache', required=True)
    o = ap.parse_args()
    osm = json.load(open(o.osm))
    R = rasters(o.cache)
    # A scene can miss a few edge pixels. Borrow them from the other dates.
    for k in ('rgb', 'red', 'nir'):
        a = R[k]
        a[a <= 0] = np.nan
        usable = np.isnan(a).reshape(len(a), -1).mean(1) < 0.5
        print(k, 'usable scenes', int(usable.sum()), 'of', len(a))
        mid = np.nanmedian(a[usable], 0)
        R[k] = np.where(np.isnan(a), mid, a)
    # Surface colour, without rooftops and with the relief shading removed.
    cand, excess = rooftops(R['rgb'])
    zoom = lambda a: grid_at(a, *np.meshgrid(*(np.arange(-INNER + PIX / 2, INNER, PIX),) * 2), INNER, INNER_STEP, 0)
    dem10 = zoom(R['inner'])
    green = np.median(np.stack([delight(R['rgb'][i], dem10, PIX, SUN[i]) for i in GREEN]), 0)
    roof = nd.binary_dilation(excess > 14, iterations=1)
    green = np.stack([fill(c, roof, 2.2) for c in green])
    core = srgb(green / 255 * 0.355 * 2.4)
    Image.fromarray((core.transpose(1, 2, 0) * 255).round().astype(np.uint8)).save(ROOT / 'assets/world/core.webp', quality=88, method=6)
    demf = nd.zoom(R['outer'], 600 / 601, order=1)
    far = np.stack([delight(np.nan_to_num(t), demf, OUTER_STEP, SUN[i]) for i, t in zip(GREEN, R['far'])])
    far[np.isnan(R['far'])] = np.nan
    far = np.nanmedian(far, 0)
    bad = np.isnan(far[0]) | (far[0] < 4)
    # The swath ends over the coastal plain. Continue it from colour at a similar elevation.
    for c in far:
        ok = ~bad
        fit = np.polyfit(np.log(np.maximum(demf[ok], 40)), c[ok], 2)
        c[bad] = np.polyval(fit, np.log(np.maximum(demf[bad], 40)))
    edge = np.clip(nd.distance_transform_edt(~bad) / 10, 0, 1)
    soft = np.stack([nd.gaussian_filter(c, 5) for c in far])
    far = far * edge + soft * (1 - edge)
    Image.fromarray((srgb(far / 255 * 0.355 * 2.4).transpose(1, 2, 0) * 255).round().astype(np.uint8)).save(ROOT / 'assets/world/outer.webp', quality=84, method=6)

    ndvi = np.median((R['nir'] - R['red']) / np.maximum(R['nir'] + R['red'], 1), 0)
    ndvi = fill(ndvi, roof, 2)
    print('ndvi', np.percentile(ndvi, [5, 50, 95]).round(2))
    net = roads(osm)
    xy, hw = road_points(net)
    mx, mz = local(43.1048839, 17.2597673)
    H = homes(cand, R['inner'], xy, hw, osm, [(mx - 26, mz + 4, 42), (mx - 62, mz + 2, 30)])

    gz, gx = np.gradient(nd.gaussian_filter(dem10, 1), PIX)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    settled = np.zeros_like(dem10)
    i, j = ((H[:, k] + INNER) / PIX for k in (0, 1))
    np.add.at(settled, (j.astype(int), i.astype(int)), 1)
    settled = np.clip(nd.gaussian_filter(settled, 8) * 170, 0, 1)
    ramp = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)
    lush = ramp(0.3, 0.72, ndvi)
    # Terraces surround the settlements. WorldCover labels most of them as shrub.
    farm = ramp(0.16, 0.75, settled) * ramp(5, 13, slope) * (1 - ramp(43, 50, slope)) * (0.45 + 0.55 * lush)
    farm = nd.gaussian_filter(farm, 0.8)
    trees = np.clip(ramp(0.42, 0.8, ndvi) * 0.62 + 0.38 * nd.gaussian_filter((R['cover'] == 10) * 1.0, 0.8), 0, 1) * (1 - 0.35 * farm)
    b8 = lambda a: np.clip(a * 255, 0, 255).round().astype(np.uint8)

    parts, head, at = [], {}, 0

    def put(name, a, **meta):
        nonlocal at
        raw = a.tobytes()
        raw += b'\0' * (-len(raw) % 4)
        head[name] = dict(at=at, type=a.dtype.name, shape=list(a.shape), **meta)
        parts.append(raw)
        at += len(raw)

    def heights(name, a, step, half):
        q = np.round(a * 20).astype(np.int32)       # 5 cm
        d = np.diff(q, axis=1, prepend=q[:, :1] * 0).astype(np.int32)
        put(name, ((d + 32768) % 65536 - 32768).astype('<i2'), step=step, half=half, unit=0.05)

    heights('inner', R['inner'], INNER_STEP, INNER)
    heights('outer', R['outer'], OUTER_STEP, OUTER)
    for k, a in dict(trees=trees, farm=farm, lush=lush).items():
        put(k, b8(a), step=PIX, half=INNER)
    q = np.zeros((len(H), 7), '<i2')
    q[:, 0], q[:, 1] = np.round(H[:, 0] * 10), np.round(H[:, 1] * 10)
    q[:, 2] = np.round(((H[:, 2] + math.pi) % (2 * math.pi) - math.pi) * 10000)
    q[:, 3], q[:, 4], q[:, 5], q[:, 6] = H[:, 3] * 10, H[:, 4] * 10, H[:, 5], H[:, 6]
    put('homes', q)
    head['roads'] = net
    head['origin'] = dict(lat=LAT0, lon=LON0, kx=KX, kz=KZ, halfX=HALF_X, halfZ=HALF_Z)
    h = json.dumps(head, ensure_ascii=False, separators=(',', ':')).encode()
    h += b' ' * (-(len(h) + 4) % 4)
    blob = gzip.compress(struct.pack('<I', len(h)) + h + b''.join(parts), 9, mtime=0)
    (ROOT / 'assets/world/fayfa.bin').write_bytes(blob)
    for f in ('fayfa.bin', 'core.webp', 'outer.webp'):
        print(f, (ROOT / 'assets/world' / f).stat().st_size // 1024, 'kB')
    Image.fromarray(np.concatenate([b8(trees), b8(farm), b8(lush)], 1)).save(Path(o.cache) / 'masks.png')


if __name__ == '__main__':
    main()
