"""Build the Freetown map data: a detailed city terrain grid (A, 30 m), a peninsula grid (B, 60 m),
buildings, roads, trees and venue outlines. Landmark models and the generic buildings they hide are
handled at runtime (see landmarks.py and landmarks.js). Run from a folder holding
ov2/*.parquet (Overture extracts; for the north shore use the wider ov3 extract and tiles13b), tiles/ (terrarium z14) and tiles13/ (terrarium z13)."""
import math, glob, json, os, sys, base64
import numpy as np, shapely, pyarrow.parquet as pq
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else '../data/'
os.makedirs(OUT, exist_ok=True)
LAT0, LON0 = 8.48725, -13.23567
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110574
fx = lambda lon: (lon - LON0) * KX
fz = lambda lat: -(lat - LAT0) * KZ
P = lambda g: shapely.transform(g, lambda c: np.c_[(c[:, 0] - LON0) * KX, -(c[:, 1] - LAT0) * KZ])
R = lambda n: pq.read_table('ov2/' + n + '.parquet').to_pylist()
G = lambda r: shapely.from_wkb(r['geometry'])
SAVE = lambda name, arr: open(OUT + name + '.txt', 'w').write(base64.b64encode(arr.tobytes()).decode())

def mosaic(folder, z):
    tiles = {}
    for f in glob.glob(folder + '/*.png'):
        x, y = map(int, os.path.basename(f)[:-4].split('_'))
        a = np.asarray(Image.open(f).convert('RGB')).astype(np.float64)
        tiles[(x, y)] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    xs = sorted({k[0] for k in tiles}); ys = sorted({k[1] for k in tiles})
    M = np.zeros((len(ys) * 256, len(xs) * 256))
    for (x, y), a in tiles.items():
        M[(y - ys[0]) * 256:(y - ys[0] + 1) * 256, (x - xs[0]) * 256:(x - xs[0] + 1) * 256] = a
    def sample(LON, LAT):
        n = 2 ** z
        px = (LON + 180) / 360 * n * 256 - xs[0] * 256
        py = (1 - np.arcsinh(np.tan(np.radians(LAT))) / math.pi) / 2 * n * 256 - ys[0] * 256
        i0 = np.clip(np.floor(px).astype(int), 0, M.shape[1] - 2); j0 = np.clip(np.floor(py).astype(int), 0, M.shape[0] - 2)
        tx = px - i0; ty = py - j0
        return M[j0, i0] * (1 - tx) * (1 - ty) + M[j0, i0 + 1] * tx * (1 - ty) + M[j0 + 1, i0] * (1 - tx) * ty + M[j0 + 1, i0 + 1] * tx * ty
    return sample

lands = [P(G(r)) for r in R('land') if r['subtype'] == 'land' and G(r).geom_type in ('Polygon', 'MultiPolygon')]
LAND = shapely.union_all(lands); shapely.prepare(LAND)
water = [P(G(r)) for r in R('water') if r['subtype'] in ('physical', 'ocean', 'lake', 'reservoir', 'pond') and G(r).geom_type in ('Polygon', 'MultiPolygon')]
beaches = [P(G(r)) for r in R('land') if r['class'] == 'beach' and G(r).geom_type != 'Point']
lc = R('land_cover'); ld = R('land'); lu = R('land_use')
LC = {'forest': 2, 'shrub': 3, 'grass': 4, 'barren': 5, 'crop': 6, 'wetland': 7, 'mangrove': 7, 'urban': 12}

def grid(W, E, N, S, step, sample, name):
    X0, X1, Z0, Z1 = fx(W), fx(E), fz(N), fz(S)
    nx = int((X1 - X0) // step) + 1; nz = int((Z1 - Z0) // step) + 1
    GX, GZ = np.meshgrid(X0 + np.arange(nx) * step, Z0 + np.arange(nz) * step)
    el = sample(GX / KX + LON0, -GZ / KZ + LAT0).ravel()
    pts = shapely.points(GX.ravel(), GZ.ravel())
    inl = shapely.contains(LAND, pts)
    for w in water: inl &= ~shapely.contains(w, pts)
    for g in beaches: inl |= shapely.contains(g, pts)
    cls = np.where(inl, 1, 0).astype(np.uint8)
    def paint(polys, c):
        for g in polys:
            m = shapely.contains(g, pts) & inl; cls[m] = c
    for sub, c in LC.items(): paint([P(G(r)) for r in lc if r['subtype'] == sub and G(r).geom_type != 'Point'], c)
    paint([P(G(r)) for r in ld if r['subtype'] == 'shrub' and G(r).geom_type != 'Point'], 3)
    paint([P(G(r)) for r in ld if r['subtype'] == 'forest' and G(r).geom_type != 'Point'], 2)
    paint([P(G(r)) for r in ld if r['subtype'] == 'wetland' and G(r).geom_type != 'Point'], 7)
    paint(beaches, 8)
    paint([P(G(r)) for r in lu if G(r).geom_type != 'Point' and (r['class'] in ('park', 'golf_course', 'pitch', 'grass', 'stadium') or r['subtype'] in ('park', 'golf', 'managed'))], 9)
    paint([P(G(r)) for r in lu if r['subtype'] == 'cemetery' and G(r).geom_type != 'Point'], 10)
    paint([P(G(r)) for r in lu if r['subtype'] == 'developed' and r['class'] == 'industrial' and G(r).geom_type != 'Point'], 11)
    el = np.where(inl, np.maximum(el, 2.5), np.minimum(el, -6.0))
    L2 = inl.reshape(nz, nx); nb = np.zeros_like(L2)
    nb[1:] |= L2[:-1]; nb[:-1] |= L2[1:]; nb[:, 1:] |= L2[:, :-1]; nb[:, :-1] |= L2[:, 1:]
    el = np.where((~inl) & nb.ravel(), -1.0, el)
    SAVE('height' + name, np.clip(np.round(el * 10), -32000, 32000).astype('<i2')); SAVE('class' + name, cls)
    print('grid', name, nx, nz, 'max', round(el.max()))
    return {'x0': X0, 'z0': Z0, 'step': step, 'nx': nx, 'nz': nz}

A = grid(-13.302, -13.165, 8.505, 8.405, 30, mosaic('tiles', 14), 'A')
B = grid(-13.315, -13.08, 8.665, 8.085, 60, mosaic('tiles13', 13), 'B')
X0, X1 = B['x0'], B['x0'] + (B['nx'] - 1) * 60; Z0, Z1 = B['z0'], B['z0'] + (B['nz'] - 1) * 60

bt = pq.read_table('ov2/building.parquet', columns=['geometry', 'num_floors', 'height', 'names']).to_pylist()
geoms = P(shapely.from_wkb([r['geometry'] for r in bt]))

# buildings (coordinates in 2 m units so the whole peninsula fits int16)
area = shapely.area(geoms); env = shapely.oriented_envelope(geoms)
rng = np.random.default_rng(7); rows = []
stad = shapely.Polygon(json.load(open(OUT + 'venues.json'))['stadium'][0]).buffer(5) if os.path.exists(OUT + 'venues.json') else None
for k in np.nonzero(area >= 12)[0]:
    g = env[k]
    if g.geom_type != 'Polygon': continue
    c = np.asarray(g.exterior.coords); cx, cz = c[:4].mean(0)
    if not (X0 < cx < X1 and Z0 < cz < Z1): continue
    if stad is not None and stad.contains(shapely.Point(cx, cz)): continue
    e1 = c[1] - c[0]; e2 = c[2] - c[1]; w = np.hypot(*e1); d = np.hypot(*e2); ang = math.atan2(e1[1], e1[0]) % math.pi
    r = bt[k]; a = area[k]
    if r['height']: h = r['height']
    elif r['num_floors']: h = r['num_floors'] * 3.2
    else:
        f = 1 if a < 60 else (1 + rng.integers(0, 2) if a < 150 else (2 + rng.integers(0, 2) if a < 350 else 2 + rng.integers(0, 4)))
        if math.hypot(cx, cz) < 1300 and a > 80: f += rng.integers(0, 3)
        h = f * 3.2 + 0.6
    rows.append((round(cx / 2), round(cz / 2), min(255, round(w * 2)), min(255, round(d * 2)), round(ang / math.pi * 255) % 256, min(255, round(h * 2))))
A_ = np.array(rows)
b = np.zeros(len(A_), dtype=[('x', '<i2'), ('z', '<i2'), ('w', 'u1'), ('d', 'u1'), ('a', 'u1'), ('h', 'u1')])
for i, key in enumerate(['x', 'z', 'w', 'd', 'a', 'h']): b[key] = A_[:, i]
SAVE('buildings', b); print('buildings', len(b))

RC = {'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3, 'unclassified': 4, 'residential': 4, 'service': 5, 'pedestrian': 5}
buf = []; nseg = 0
for r in R('segment'):
    if r['subtype'] != 'road' or r['class'] not in RC: continue
    c = np.asarray(P(G(r)).coords)
    m = (c[:, 0] > X0) & (c[:, 0] < X1) & (c[:, 1] > Z0) & (c[:, 1] < Z1)
    if m.sum() < 2: continue
    c = np.round(c[m] / 2).astype('<i2')
    buf.append(np.array([RC[r['class']], len(c)], dtype='<i2')); buf.append(c.ravel()); nseg += 1
SAVE('roads', np.concatenate(buf).astype('<i2')); print('roads', nseg)

T = np.array([[p.x, p.y] for p in (P(G(r)) for r in ld if r['subtype'] == 'tree' and r['class'] == 'tree')])
T = T[(T[:, 0] > X0) & (T[:, 0] < X1) & (T[:, 1] > Z0) & (T[:, 1] < Z1)]
SAVE('trees', np.round(T / 2).astype('<i2')); print('trees', len(T))
json.dump({'A': A, 'B': B, 'unit': 2}, open(OUT + 'meta.json', 'w'))
print(json.dumps({'A': A, 'B': B}))
