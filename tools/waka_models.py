# Freetown landmark 3D models for Waka Waka SL: State House, St George's Cathedral, National Stadium,
# Radisson Blu Mammy Yoko, The Lead Hotel. Procedural low-poly models (trimesh + shapely); local frame x east,
# y north, z up, metres; exported as Y-up glTF binary. Run:  python3 waka_models.py [name ...]  -> models/<name>.glb
# (Supplied by the site owner. tools/bake_models.py turns these into models3d.js for the map.)
import json, math, os, sys, colorsys
import numpy as np, trimesh
from shapely.geometry import Polygon, Point, LineString, box as sbox
from shapely.geometry.polygon import orient
from shapely.validation import make_valid
from shapely import affinity

# ---------------- modelling kit ----------------
C = dict(white=(245,244,238), cream=(232,222,196), stone=(200,190,170), grey=(150,150,150), dgrey=(80,82,86),
         glass=(90,140,180), blue=(40,95,170), lblue=(120,175,220), red=(180,50,40), terracotta=(176,84,52),
         green=(70,140,60), grass=(96,160,72), dgreen=(40,95,45), sand=(226,206,160), water=(40,120,170),
         wood=(130,90,55), thatch=(170,135,80), yellow=(235,190,60), orange=(225,120,40), black=(30,30,32),
         track=(170,70,55), mgreen=(30,120,80), concrete=(185,182,175), steel=(120,125,130), rust=(140,70,45),
         pink=(220,150,160), purple=(110,70,140), teal=(40,150,150), gold=(205,165,60))
C.update(tiles=(176,88,62), parasol=(222,205,170), turq=(70,200,215), oiled=(52,44,36), royal=(30,70,190), laterite=(104,46,34), laterite_d=(80,36,27), slate=(70,72,78), frame=(60,70,82), teal=(46,78,88), roofgrey=(118,120,124), stonec=(222,210,182), seatg=(40,140,70), seatgd=(30,110,55), seatr=(190,30,35), seat=(30,90,170), seat2=(20,60,130),
         pier=(205,200,190), lgrey=(215,215,210), pool=(70,190,215), bougain=(205,60,140), rock=(120,105,90), flaggreen=(30,150,70),
         flagblue=(0,90,170), sign=(0,60,150), pane=(45,60,75), lane=(240,240,240), pitch2=(80,145,60))
C.update(peach=(236,190,150), beige=(222,205,175), charcoal=(55,58,64), glassb=(70,120,170), purple=(110,50,150), deck=(150,110,75))

VIBRANCE = 1.28     # saturation boost for coloured materials (whites/greys stay neutral)
BRIGHTEN = 1.05
def vivid(col):
    r, g, b = [c/255 for c in col]; h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if s > 0.08: s = min(1.0, s*VIBRANCE + 0.04); v = min(1.0, v*BRIGHTEN)
    return colorsys.hsv_to_rgb(h, s, v)

class Model:
    def __init__(self): self.parts = {}
    def add(self, mesh, color):
        col = C[color] if isinstance(color, str) else color
        self.parts.setdefault(tuple(col), []).append(mesh)
        return mesh
    def scene(self):
        sc = trimesh.Scene()
        R = trimesh.transformations.rotation_matrix(-math.pi/2, [1,0,0])  # Z-up -> Y-up
        for i,(col, ms) in enumerate(self.parts.items()):
            m = trimesh.util.concatenate(ms); m.apply_transform(R)
            mat = trimesh.visual.material.PBRMaterial(baseColorFactor=list(vivid(col))+[1.0], metallicFactor=0.0, roughnessFactor=0.85)
            m.visual = trimesh.visual.TextureVisuals(material=mat)
            sc.add_geometry(m, node_name=f"part{i}", geom_name=f"part{i}")
        return sc

def poly(pts):
    p = Polygon(pts)
    if not p.is_valid:
        p = make_valid(p)
        if p.geom_type != 'Polygon': p = max(p.geoms, key=lambda g: g.area if g.geom_type=='Polygon' else 0)
    return p.buffer(0)

def extrude(M, pts_or_poly, h, color, z0=0.0):
    g = pts_or_poly
    if hasattr(g, 'geom_type') and g.geom_type != 'Polygon':
        last = None
        for part in getattr(g, 'geoms', []):
            if part.geom_type in ('Polygon', 'MultiPolygon', 'GeometryCollection') and part.area > 0.01: last = extrude(M, part, h, color, z0)
        return last
    p = pts_or_poly if isinstance(pts_or_poly, Polygon) else poly(pts_or_poly)
    if p.is_empty or p.area < 0.01: return None
    m = trimesh.creation.extrude_polygon(p, h); m.apply_translation([0,0,z0]); return M.add(m, color)

def box(M, cx, cy, z0, sx, sy, sz, color, rot=0.0):
    m = trimesh.creation.box([sx,sy,sz]); m.apply_translation([0,0,sz/2])
    m.apply_transform(trimesh.transformations.rotation_matrix(rot,[0,0,1])); m.apply_translation([cx,cy,z0]); return M.add(m,color)

def frustum(r1, r2, h, n=16):
    a = np.linspace(0, 2*np.pi, n, endpoint=False)
    v = np.vstack([np.c_[r1*np.cos(a), r1*np.sin(a), np.zeros(n)], np.c_[r2*np.cos(a), r2*np.sin(a), np.full(n,h)], [[0,0,0],[0,0,h]]])
    f = []
    for i in range(n):
        j=(i+1)%n; f += [[i,j,n+j],[i,n+j,n+i],[2*n,j,i],[2*n+1,n+i,n+j]]
    return trimesh.Trimesh(v, f)

def cyl(M, cx, cy, z0, r, h, color, sections=16, r2=None):
    if r2 is None:
        m = trimesh.creation.cylinder(radius=r, height=h, sections=sections); m.apply_translation([0,0,h/2])
    else:
        m = trimesh.creation.cone(radius=r, height=h, sections=sections) if r2 == 0 else frustum(r, r2, h, sections)
    m.apply_translation([cx,cy,z0]); return M.add(m,color)

def cone(M, cx, cy, z0, r, h, color, sections=12): return cyl(M,cx,cy,z0,r,h,color,sections,r2=0)

def sphere(M, cx, cy, cz, r, color, sub=1):
    s = trimesh.creation.icosphere(subdivisions=sub, radius=r); s.apply_translation([cx,cy,cz]); return M.add(s,color)

def obb(p):
    r = p.minimum_rotated_rectangle; xs, ys = r.exterior.coords.xy
    e = [(xs[i+1]-xs[i], ys[i+1]-ys[i]) for i in range(2)]
    l0, l1 = math.hypot(*e[0]), math.hypot(*e[1])
    if l0 >= l1: L, W, ang = l0, l1, math.atan2(e[0][1], e[0][0])
    else: L, W, ang = l1, l0, math.atan2(e[1][1], e[1][0])
    return r.centroid.x, r.centroid.y, L, W, ang

def gable(M, cx, cy, z0, L, W, rh, ang, color, overhang=0.4):
    L += 2*overhang; W += 2*overhang
    v = np.array([[-L/2,-W/2,0],[L/2,-W/2,0],[L/2,W/2,0],[-L/2,W/2,0],[-L/2,0,rh],[L/2,0,rh]])
    f = [[0,1,5],[0,5,4],[2,3,4],[2,4,5],[0,4,3],[1,2,5],[0,3,2],[0,2,1]]
    m = trimesh.Trimesh(v,f); m.fix_normals()
    m.apply_transform(trimesh.transformations.rotation_matrix(ang,[0,0,1])); m.apply_translation([cx,cy,z0]); return M.add(m,color)

def crenellate(M, p, z, color, step=2.0, size=0.8, h=0.9):
    p = p if isinstance(p, Polygon) else poly(p)
    ring_ = p.exterior; n = int(ring_.length // step)
    for i in range(n):
        pt = ring_.interpolate(i*step); box(M, pt.x, pt.y, z, size, size, h, color)

def palm(M, x, y, z0=0, h=8.0):
    cyl(M, x, y, z0, 0.22, h, 'wood', 6, r2=0.16)
    for k in range(6):
        a = k*math.pi/3
        b = trimesh.creation.box([3.2,0.7,0.12]); b.apply_translation([1.5,0,0])
        b.apply_transform(trimesh.transformations.rotation_matrix(-0.35,[0,1,0]))
        b.apply_transform(trimesh.transformations.rotation_matrix(a,[0,0,1])); b.apply_translation([x,y,z0+h]); M.add(b,'green')

def tree(M, x, y, z0=0, h=6.0, r=2.6, color='dgreen'):
    cyl(M, x, y, z0, 0.3, h*0.55, 'wood', 6); sphere(M, x, y, z0+h*0.55+r*0.6, r, color)

def umbrella(M, x, y, z0=0, color='white', r=1.4):
    cyl(M, x, y, z0, 0.05, 2.3, 'wood', 5); cone(M, x, y, z0+2.0, r, 0.6, color, 8)

def ground(M, p, color='grass', h=0.2, z0=0.0): return extrude(M, p, h, color, z0)

def beam(M, p, q, t, color):
    p, q = np.array(p, float), np.array(q, float); d = q - p; L = np.linalg.norm(d)
    if L < 1e-6: return
    m = trimesh.creation.box([t, t, L]); m.apply_translation([0, 0, L/2])
    z = np.array([0, 0, 1.0]); v = d / L; ax = np.cross(z, v); s_ = np.linalg.norm(ax); c_ = np.dot(z, v)
    if s_ > 1e-9: m.apply_transform(trimesh.transformations.rotation_matrix(math.atan2(s_, c_), ax / s_))
    elif c_ < 0: m.apply_transform(trimesh.transformations.rotation_matrix(math.pi, [1, 0, 0]))
    m.apply_translation(p); M.add(m, color)

def lattice_mast(M, x, y, h, base=4.0, color='red', color2='white', seg=10):
    half = lambda z: (base/2)*(1 - z/h) + 0.35
    corners = lambda z: [(x+sx*half(z), y+sy*half(z), z) for sx, sy in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    for i in range(seg):
        z0, z1 = h*i/seg, h*(i+1)/seg; c0, c1 = corners(z0), corners(z1)
        col = color if (i >= seg-4 and i % 2 == 1) else color2
        for k in range(4):
            beam(M, c0[k], c1[k], 0.22, col); beam(M, c1[k], c1[(k+1)%4], 0.12, col)
            beam(M, c0[k], c1[(k+1)%4], 0.08, col); beam(M, c0[(k+1)%4], c1[k], 0.08, col)
    cyl(M, x, y, h, 0.15, 6, 'steel', 5)

def rect(cx, cy, L, W, ang=0):
    r = sbox(-L/2, -W/2, L/2, W/2); r = affinity.rotate(r, ang, use_radians=True, origin=(0,0)); return affinity.translate(r, cx, cy)

def edges(p, minlen=0.0):
    p = orient(p, 1.0); xs, ys = p.exterior.coords.xy
    for i in range(len(xs)-1):
        x0,y0,x1,y1 = xs[i],ys[i],xs[i+1],ys[i+1]; L = math.hypot(x1-x0,y1-y0)
        if L >= minlen: yield x0,y0,x1,y1,L,(y1-y0)/L,-(x1-x0)/L

def windows(M, p, z0, n, fh, w, h, spacing, color, sill=0.9, depth=0.12, frame=None, fpad=0.18, skip=None):
    for x0,y0,x1,y1,L,nx,ny in edges(p, spacing):
        k = int(L // spacing); a = math.atan2(y1-y0, x1-x0)
        for f in range(n):
            for i in range(k):
                if skip and skip(f, i, k): continue
                t = (i+0.5)/k; cx, cy = x0+(x1-x0)*t + nx*depth/2, y0+(y1-y0)*t + ny*depth/2
                z = z0 + f*fh + sill
                if frame: box(M, cx, cy, z-fpad, w+2*fpad, depth, h+2*fpad, frame, a)
                box(M, cx+nx*0.03, cy+ny*0.03, z, w, depth, h, color, a)

def lancet(M, cx, cy, z, w, h, a, color, depth=0.2):
    box(M, cx, cy, z, w, depth, h, color, a)
    m = trimesh.creation.box([w/1.414, depth, w/1.414]); m.apply_transform(trimesh.transformations.rotation_matrix(math.pi/4,[0,1,0]))
    m.apply_transform(trimesh.transformations.rotation_matrix(a,[0,0,1])); m.apply_translation([cx,cy,z+h]); M.add(m, color)

def ring(p, inset): return p.difference(p.buffer(-inset))

def railing_ring(M, p, z, h, color, t=0.15):
    r = ring(p, t)
    if not r.is_empty: extrude(M, r, h, color, z)

def bands_cyl(M, x, y, z0, r, n, fh, wall, band, band_h=1.2, sections=28):
    cyl(M, x, y, z0, r, n*fh, wall, sections)
    for f in range(n): cyl(M, x, y, z0+f*fh+fh*0.35, r+0.06, band_h, band, sections)
    return z0 + n*fh

def flag_sl(M, x, y, z):
    cyl(M, x, y, z, 0.08, 8, 'steel', 6)
    for k,c in enumerate(['flaggreen','white','flagblue']): box(M, x+1.0, y, z+7.4-0.5*(k+1), 1.9, 0.04, 0.5, c)

def pirogue(M, x, y, ang, L=12, W=1.7, c1='blue', c2='yellow', z0=0.1):
    v = np.array([[-L/2,0,1.0],[L/2,0,1.1],[-L/2+1.5,-W/2,0.7],[L/2-1.5,-W/2,0.7],[-L/2+1.5,W/2,0.7],[L/2-1.5,W/2,0.7],
                  [-L/2+2,-W/3,0],[L/2-2,-W/3,0],[-L/2+2,W/3,0],[L/2-2,W/3,0]])
    m = trimesh.convex.convex_hull(v); m.apply_transform(trimesh.transformations.rotation_matrix(ang,[0,0,1])); m.apply_translation([x,y,z0]); M.add(m, c1)
    box(M, x, y, z0+0.55, L-3.2, W*0.95, 0.18, c2, ang)
    box(M, x-math.cos(ang)*(L/2-0.6), y-math.sin(ang)*(L/2-0.6), z0+0.6, 0.5, 0.4, 0.9, 'black', ang)

# ---------------- OpenStreetMap footprints (local metres) ----------------
O = {"stadium":{"c":[8.479613,-13.249002],"ol":[[-26.8,-115.1],[-11.3,-119.5],[5.2,-121.3],[22.1,-119],[37.9,-113.1],[50.7,-105.1],[60.6,-95.7],[69.9,-81.4],[75.6,-68.1],[78.8,-53.8],[80.9,-40.7],[83,-27.1],[83.8,-13.8],[83.6,-0.9],[82.4,13.2],[80.6,25.7],[77.8,39.3],[73.6,53.1],[68.5,67],[62.5,80.4],[53,94.8],[42.1,103.7],[31.4,110.4],[19.2,115.1],[5.9,118.4],[-3.4,119.2],[-13.4,118.3],[-25.6,115.3],[-36.1,111.1],[-48.4,103.1],[-59.8,92.5],[-68.4,79.7],[-74.1,66.5],[-78.8,45.1],[-83.8,29.3],[-85,11.4],[-84.4,-9.3],[-82,-28.1],[-77.7,-47.6],[-69.8,-66.7],[-65,-78.6],[-60.4,-86.3],[-51.9,-96.8],[-40.2,-107.4],[-26.8,-115.1]]},"statehouse":{"c":[8.486514,-13.234139],"ol":[[20.9,-17],[18,-21.3],[6.9,-14.2],[-4.8,-7.2],[-8.3,-7.4],[-8.7,-12.6],[-16.1,-13.2],[-17.9,3.5],[-27.5,1.5],[-38.7,-0.5],[-40.5,11.8],[-20.1,14.7],[-21.7,22.3],[-2.9,25.6],[-2.5,21.2],[-5.3,20],[-2.4,6.2],[0,9.4],[7.6,4.4],[5.6,1.2],[19.5,-8],[47.2,1.2],[49.9,-7.7],[20.9,-17]]},"lead":{"c":[8.494746,-13.29525],"ol":[[-8.9,-26.6],[-7.3,10.1],[-1.9,9.8],[-1.8,13.1],[-6.1,13.3],[-5.9,17.7],[3.6,17.2],[3.3,11.6],[11.2,11.3],[9.8,-19.9],[4.9,-19.7],[4.5,-27.2],[-8.9,-26.6]]},"radisson":{"c":[8.492257,-13.289996],"ol":[[-30.2,-10.1],[6.2,-9.4],[9.2,-10.7],[17.5,-1.5],[15.6,-1.6],[9.5,4.1],[9.4,6.2],[7.4,9.7],[5.5,8],[-30,8.4],[-30.2,-10.1]]},"cathedral":{"c":[8.490009,-13.23576],"ol":[[13.1,19.5],[3.7,12.8],[5.2,10.7],[-14.4,-3.3],[-14.6,-4.8],[-13.2,-6.7],[-8.5,-11.5],[-7,-10.5],[-5.3,-12.8],[-6.9,-13.9],[-2.2,-20.5],[28.4,1.3],[18.2,15.7],[16.6,14.6],[13.1,19.5]]}}
def P(key): return poly(O[key]['ol'])

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'models')
B = {}
def reg(fn): B[fn.__name__] = fn; return fn
K = 0.377  # metres per pixel of the aerial images used for layout
def img(px, py, ox, oy): return ((px-ox)*K, (oy-py)*K)

# ---------------- models ----------------
@reg
def state_house(M):
    p = P('statehouse'); FHs = 3.6; n = 4
    ground(M, p.buffer(8), 'lgrey', 0.15)
    extrude(M, p, n*FHs, 'white', 0.15)
    windows(M, p, 0.15, n, FHs, 1.3, 2.1, 3.0, 'pane', 0.8, frame='teal', fpad=0.12)
    for f in range(1, n): extrude(M, ring(p.buffer(0.35), 0.5), 0.25, 'white', 0.15+f*FHs)
    extrude(M, p.buffer(0.9), 0.45, 'teal', 0.15+n*FHs)
    extrude(M, p.buffer(-0.6), 1.0, 'white', 0.6+n*FHs)
    tx, ty = 44.0, -3.0
    top = bands_cyl(M, tx, ty, 0.15, 5.2, 5, FHs, 'white', 'pane', 1.1)
    cyl(M, tx, ty, top, 6.4, 0.45, 'teal', 32); cyl(M, tx, ty, top+0.45, 3.0, 2.6, 'white', 24); cyl(M, tx, ty, top+3.05, 3.6, 0.3, 'teal', 24)
    flag_sl(M, tx, ty, top+3.35)
    wall = LineString([(-50, -28), (-8, -32), (30, -30)]).buffer(0.25, cap_style=2)
    extrude(M, wall, 2.2, 'white', 0.15)
    for gx in (-8, -1): box(M, gx, -31.5, 0.15, 1.4, 1.4, 3.6, 'terracotta'); box(M, gx, -31.5, 3.75, 1.7, 1.7, 0.3, 'white')
    for k in range(5): flag_sl(M, -24+k*4.5, -22, 0.15)
    for (x, y) in [(-46,-20),(20,-24),(55,10),(-30,25)]: palm(M, x, y, 0.15, 11)

def balcony_block(M, p, n, fh, z0=0.15):
    core = p.buffer(-1.6)
    extrude(M, core, n*fh+0.4, 'pane', z0)
    windows(M, core, z0, n, fh, 1.6, 2.2, 3.6, 'frame', 0.2, depth=0.06)
    for f in range(n+1):
        z = z0 + f*fh
        extrude(M, p, 0.3, 'white', z)
        if f < n: railing_ring(M, p, z+0.3, 1.05, 'white', 0.18)
    for x0,y0,x1,y1,L,nx,ny in edges(p, 8):
        a = math.atan2(y1-y0, x1-x0); k = int(L//4)
        for i in range(1, k):
            t = i/k; box(M, x0+(x1-x0)*t-nx*0.8, y0+(y1-y0)*t-ny*0.8, z0, 0.2, 1.6, n*fh, 'white', a)
    return z0 + n*fh

@reg
def radisson(M):
    o = (360, 360); FHr = 3.2; n = 6
    ground(M, Polygon([img(*q, *o) for q in [(230,250),(470,240),(600,330),(560,560),(400,600),(200,560)]]), 'grass', 0.15)
    w1 = P('radisson'); top1 = balcony_block(M, w1, n, FHr)
    (x0,y0),(x1,y1) = img(425,340,*o), img(510,440,*o); L2 = math.hypot(x1-x0,y1-y0); a2 = math.atan2(y1-y0,x1-x0)
    w2 = rect((x0+x1)/2, (y0+y1)/2, L2, 16, a2); balcony_block(M, w2, n, FHr)
    for p in (w1, w2): extrude(M, p.buffer(-0.3), 0.6, 'lgrey', top1+0.3)
    tx, ty = img(428, 338, *o); th = 10*FHr
    box(M, tx, ty, 0.15, 10, 11, th, 'white', a2)
    ux, uy = math.cos(a2), math.sin(a2)
    box(M, tx-uy*5.6, ty+ux*5.6, 3, 2.2, 0.3, th-5, 'pane', a2); box(M, tx+uy*5.6, ty-ux*5.6, 3, 2.2, 0.3, th-5, 'pane', a2)
    box(M, tx+uy*5.65, ty-ux*5.65, th-3.2, 6, 0.25, 2.2, 'sign', a2); box(M, tx, ty, th+0.15, 9, 10, 0.8, 'lgrey', a2)
    gx, gy = img(425, 430, *o)
    for k in range(4): ground(M, rect(gx+k*2, gy-k*6, 30-k*3, 8, -0.15), 'lgrey', 0.15 + (3-k)*1.0)
    pool = Polygon([img(*q,*o) for q in [(410,500),(470,492),(505,515),(498,548),(445,556),(408,532)]]).buffer(1.2)
    ground(M, pool.buffer(7), 'tiles', 0.3); ground(M, pool, 'turq', 0.36)
    pc_ = pool.centroid
    for k in range(9):
        an = k*2*math.pi/9; x_, y_ = pc_.x+math.cos(an)*17, pc_.y+math.sin(an)*11
        umbrella(M, x_, y_, 0.3, 'parasol', 1.9); box(M, x_+1.2, y_, 0.3, 0.8, 2.0, 0.4, 'white', an)
    rx_, ry_ = pc_.x+24, pc_.y+6
    box(M, rx_, ry_, 0.3, 14, 10, 3.6, 'pane'); box(M, rx_, ry_, 3.9, 16, 12, 0.5, 'white')
    for k in range(6): sphere(M, rx_-6+k*2.4, ry_-6.2, 3.4, 0.25, 'gold')
    cx_, cy_ = img(250, 485, *o)
    ground(M, rect(cx_, cy_, 36, 34, 0.05), 'terracotta', 0.25)
    for s in (-1,1): ground(M, rect(cx_+s*8.5, cy_, 11, 24, 0.05), 'green', 0.3); box(M, cx_+s*8.5, cy_, 0.3, 11, 0.1, 1.0, 'white', 0.05)
    px_, py_ = img(560, 205, *o); ground(M, rect(px_, py_, 60, 30, 0), 'dgrey', 0.2)
    for i in range(10): box(M, px_-25+i*5.5, py_+8, 0.2, 2, 4.4, 1.5, ['white','grey','black','blue','white'][i%5])
    for q in [(300,420),(330,470),(380,520),(520,520),(540,470),(290,300),(470,560),(360,560),(400,575),(430,585),(515,560),(395,480),(520,490)]: palm(M, *img(*q,*o), 0.15, 10)

@reg
def lead_hotel(M):
    o = (407, 350); A = math.radians(-71.6); FHl = 3.2
    ground(M, Polygon([img(*q,*o) for q in [(360,270),(470,250),(560,300),(615,330),(620,420),(560,470),(480,510),(400,510),(360,420)]]), 'lgrey', 0.15)
    beach = Polygon([img(*q,*o) for q in [(560,180),(640,200),(720,420),(700,520),(620,460),(600,330)]])
    sea = Polygon([img(*q,*o) for q in [(640,200),(720,420),(700,520),(820,560),(860,180),(700,150)]])
    ground(M, beach, 'sand', 0.12); ground(M, sea, 'water', 0.05, -0.1)
    blocks = [((407,350), 49, 23, 4), ((477,325), 26, 17, 3), ((515,300), 24, 19, 3), ((443,457), 28, 24, 2)]
    for (q, L, W, nf) in blocks:
        x, y = img(*q, *o); b = rect(x, y, L, W, A)
        if q == (407,350): b = P('lead')
        lo = nf-1; extrude(M, b, lo*FHl, 'white', 0.15)
        windows(M, b, 0.15, lo, FHl, 1.4, 1.5, 3.4, 'pane', 0.9, frame='royal', fpad=0.16)
        for f in range(1, lo+1): extrude(M, ring(b.buffer(0.6), 0.9), 0.25, 'white', 0.15+f*FHl-0.1)
        bx_, by_, BL, BW, ba = obb(b); ex_, ey_ = math.cos(ba+math.pi/2), math.sin(ba+math.pi/2)
        if ex_ < 0: ex_, ey_ = -ex_, -ey_
        topf = rect(bx_ - ex_*BW*0.2, by_ - ey_*BW*0.2, BL*0.92, BW*0.6, ba).intersection(b)
        z1 = 0.15+lo*FHl
        railing_ring(M, b, z1, 1.0, 'white', 0.25)
        extrude(M, topf, FHl, 'white', z1); windows(M, topf, z1, 1, FHl, 1.4, 1.5, 3.4, 'pane', 0.9, frame='royal', fpad=0.16)
        railing_ring(M, topf, z1+FHl, 0.9, 'white', 0.25)
        for k in range(3): umbrella(M, bx_ + ex_*BW*0.32 + math.cos(ba)*(k-1)*BL*0.28, by_ + ey_*BW*0.32 + math.sin(ba)*(k-1)*BL*0.28, z1, 'white', 1.1)
        box(M, topf.centroid.x, topf.centroid.y, z1+FHl, 4, 3, 2.2, 'white', ba)
    for (q1, q2) in [((440,350),(470,330)), ((470,370),(500,330))]:
        (x0,y0),(x1,y1) = img(*q1,*o), img(*q2,*o); ground(M, LineString([(x0,y0),(x1,y1)]).buffer(1.2, cap_style=2), 'white', 0.3, 3.3)
    x, y = img(508, 420, *o); box(M, x, y, 4.0, 20, 20, 0.5, 'white', A+0.5)
    for i in range(3):
        for j in range(3): box(M, x+(i-1)*8, y+(j-1)*8, 0.15, 0.4, 0.4, 3.9, 'white')
    for k in range(6): box(M, x+(k-2.5)*2.5, y, 0.15, 0.8, 1.2, 0.8, 'wood')
    x, y = img(562, 368, *o); deck = rect(x, y, 32, 26, A+0.45); pool = rect(x, y, 19, 15, A+0.45)
    ground(M, deck, 'deck', 0.3); ground(M, pool, 'turq', 0.36)
    ua, ub = math.cos(A+0.45), math.sin(A+0.45)
    for k in range(5):
        lx, ly = x + ua*(k-2)*5 - ub*11, y + ub*(k-2)*5 + ua*11
        box(M, lx, ly, 0.3, 0.8, 2.0, 0.4, 'white', A+0.45); umbrella(M, lx+ub*1.5, ly-ua*1.5, 0.3, 'white', 1.2)
    for q in [(600,300),(610,420),(380,300),(380,470),(530,250)]: palm(M, *img(*q,*o), 0.15, 9)
    rng = np.random.default_rng(23)
    for k in range(10):
        x_, y_ = img(640+rng.uniform(-15,15), 220+k*28, *o)
        pirogue(M, x_, y_, rng.uniform(-0.5,0.5), 11, 1.7, ['blue','red','yellow','green','white','teal'][k%6], ['yellow','white','red','white','blue','yellow'][k%6], 0.12)
    for q in [(540,340),(520,400)]: sphere(M, *img(*q,*o), 1.2, 1.4, 'bougain')

@reg
def st_georges_cathedral(M):
    p = P('cathedral'); cx, cy, L, W, a = obb(p); ux, uy = math.cos(a), math.sin(a); vx, vy = -uy, ux
    ground(M, p.buffer(4), 'lgrey', 0.1)
    NL, NW, NH = L*0.78, 13.0, 12.0
    nx0, ny0 = cx + ux*L*0.06, cy + uy*L*0.06
    box(M, nx0, ny0, 0.1, NL, NW, NH, 'laterite', a); gable(M, nx0, ny0, NH+0.1, NL, NW, 6.5, a, 'roofgrey', 0.5)
    for s in (-1, 1):
        ax, ay = nx0 + s*vx*(NW/2+2.6), ny0 + s*vy*(NW/2+2.6)
        box(M, ax, ay, 0.1, NL, 5.2, 6.5, 'laterite', a)
        m = trimesh.creation.box([NL+0.6, 5.8, 0.3]); m.apply_transform(trimesh.transformations.rotation_matrix(-s*0.35,[1,0,0]))
        m.apply_transform(trimesh.transformations.rotation_matrix(a,[0,0,1])); m.apply_translation([ax, ay, 7.6]); M.add(m, 'roofgrey')
    nb = int(NL // 4.2)
    for i in range(nb+1):
        t = i/nb - 0.5
        for s in (-1, 1):
            bx, by = nx0 + ux*t*NL + s*vx*(NW/2+5.4), ny0 + uy*t*NL + s*vy*(NW/2+5.4)
            box(M, bx, by, 0.1, 0.9, 1.2, 6.0, 'laterite_d', a)
            if i < nb:
                wx, wy = nx0 + ux*(t+0.5/nb)*NL, ny0 + uy*(t+0.5/nb)*NL
                lancet(M, wx + s*vx*(NW/2+5.22), wy + s*vy*(NW/2+5.22), 1.4, 1.5, 3.6, a, 'stonec')
                lancet(M, wx + s*vx*(NW/2+5.3), wy + s*vy*(NW/2+5.3), 1.6, 1.1, 3.2, a, 'pane')
                lancet(M, wx + s*vx*(NW/2+0.08), wy + s*vy*(NW/2+0.08), 7.6, 0.9, 2.6, a, 'pane')
    ex, ey = nx0 + ux*(NL/2+3), ny0 + uy*(NL/2+3)
    box(M, ex, ey, 0.1, 6, 9, 9, 'laterite', a); gable(M, ex, ey, 9.1, 6, 9, 4.5, a, 'roofgrey', 0.3)
    lancet(M, ex+ux*3.05, ey+uy*3.05, 2.5, 1.6, 4.5, a+math.pi/2, 'pane')
    T, TH = 8.5, 26.0
    tx, ty = nx0 - ux*(NL/2+T/2-0.5), ny0 - uy*(NL/2+T/2-0.5)
    box(M, tx, ty, 0.1, T, T, TH, 'laterite', a)
    for z in (7, 14, 20): box(M, tx, ty, z, T+0.4, T+0.4, 0.35, 'laterite_d', a)
    for side in range(4):
        b = a + side*math.pi/2; ox, oy = math.cos(b), math.sin(b)
        fx, fy = tx + ox*(T/2+0.06), ty + oy*(T/2+0.06)
        lancet(M, fx + (-oy)*(-1.4), fy + ox*(-1.4), 14.8, 0.9, 3.6, b+math.pi/2, 'pane')
        lancet(M, fx + (-oy)*(1.4), fy + ox*(1.4), 14.8, 0.9, 3.6, b+math.pi/2, 'pane')
        c = trimesh.creation.cylinder(radius=1.25, height=0.25, sections=24)
        c.apply_transform(trimesh.transformations.rotation_matrix(math.pi/2, [-math.sin(b), math.cos(b), 0]))
        c.apply_translation([fx+ox*0.08, fy+oy*0.08, 22.8]); M.add(c, 'white')
        box(M, fx+ox*0.25, fy+oy*0.25, 22.7, 0.08, 0.08, 1.0, 'black', b)
        if side == 2: lancet(M, fx, fy, 0.1, 2.0, 3.4, b+math.pi/2, 'black')
    tower = rect(tx, ty, T, T, a)
    crenellate(M, tower, TH+0.1, 'laterite', 1.4, 0.7, 1.1)
    for dx, dy in [(-1,-1),(1,-1),(1,1),(-1,1)]:
        px, py = tx + ux*dx*(T/2-0.4) + vx*dy*(T/2-0.4), ty + uy*dx*(T/2-0.4) + vy*dy*(T/2-0.4)
        box(M, px, py, TH+0.1, 0.9, 0.9, 2.2, 'laterite', a); cone(M, px, py, TH+2.3, 0.6, 2.4, 'laterite_d', 4)
    cyl(M, tx, ty, TH+0.1, 0.06, 4, 'steel', 5)
    rng = np.random.default_rng(17)
    for _ in range(160):
        side = rng.integers(0, 2)*2-1; t = rng.uniform(-0.48, 0.48)
        x = nx0 + ux*t*NL + side*vx*(NW/2+5.22); y = ny0 + uy*t*NL + side*vy*(NW/2+5.22)
        box(M, x, y, rng.uniform(0.3, 5.8), rng.uniform(0.5, 1.2), 0.08, 0.35, 'laterite_d', a)
    for (x,y) in [(cx-20, cy+14),(cx+18, cy-14)]: tree(M, x, y, 0.1, 9, 3.2)

@reg
def national_stadium(M):
    p = P('stadium'); c = p.centroid
    def S(f): return affinity.scale(p, f, f, origin=c)
    ground(M, p.buffer(10), 'concrete', 0.2)
    inner = S(0.66)
    extrude(M, inner, 0.25, 'track', 0.2)
    for k in range(1, 8): lr = S(0.66 - k*0.012); extrude(M, ring(lr, 0.12), 0.05, 'lane', 0.45)
    for i in range(10): extrude(M, rect(c.x, c.y-52.5+(i+0.5)*10.5, 68, 10.5, 0), 0.08, 'grass' if i%2 else 'pitch2', 0.45)
    for ln in [rect(c.x, c.y, 68, 0.15), rect(c.x, c.y-52.4, 68, 0.15), rect(c.x, c.y+52.4, 68, 0.15), rect(c.x-33.9, c.y, 0.15, 105), rect(c.x+33.9, c.y, 0.15, 105)]:
        extrude(M, ln, 0.03, 'lane', 0.53)
    extrude(M, ring(Point(c.x, c.y).buffer(9.15, 16), 0.15), 0.03, 'lane', 0.53)
    for s in (-1, 1):
        extrude(M, ring(rect(c.x, c.y+s*44.25, 40.3, 16.5), 0.15), 0.03, 'lane', 0.53)
        box(M, c.x, c.y+s*52.6, 0.5, 7.3, 0.2, 2.44, 'white'); box(M, c.x, c.y+s*53.6, 0.5, 7.3, 2, 0.1, 'white')
    rows = 12; s0, s1 = 0.70, 0.97
    for k in range(rows):
        a0 = s0 + (s1-s0)*k/rows; a1 = s0 + (s1-s0)*(k+1)/rows
        r = S(a1).difference(S(a0))
        west = sbox(p.bounds[0]-5, c.y-50, c.x-30, c.y+50)
        extrude(M, r.difference(west), 1.2 + 1.05*k, ['seatg','seatgd','seat'][k%3] if k % 4 else 'seat2', 0.2)
        extrude(M, r.intersection(west), 1.2 + 1.05*k, 'seatr' if k%2==0 else 'red', 0.2)
    concourse = S(1.0).difference(S(0.97)); extrude(M, concourse, 14.2, 'lgrey', 0.2)
    ext = orient(S(1.0), 1.0).exterior; n = int(ext.length // 6)
    for i in range(n):
        q = ext.interpolate(i*6); q2 = ext.interpolate(i*6+0.5); ang = math.atan2(q2.y-q.y, q2.x-q.x)
        box(M, q.x, q.y, 0.2, 1.0, 1.4, 14.0, 'pier', ang)
    extrude(M, ring(S(1.0).buffer(0.8), 1.0), 1.6, 'terracotta', 11.5)
    extrude(M, ring(S(1.0).buffer(0.8), 1.0), 0.6, 'terracotta', 5.0)
    minx = p.bounds[0]
    box(M, minx+16, c.y, 17.5, 24, 110, 0.6, 'roofgrey')
    for yy in np.linspace(c.y-50, c.y+50, 9):
        cyl(M, minx+5, yy, 0.2, 0.5, 17.5, 'steel', 8); box(M, minx+16, yy, 18.1, 24, 0.4, 1.4, 'steel')
    box(M, minx+3, c.y, 0.2, 4, 40, 17, 'pier')
    box(M, c.x, p.bounds[1]-2, 8, 18, 1.2, 7, 'black'); box(M, c.x, p.bounds[1]-1.9, 15, 18.6, 1.4, 0.4, 'lgrey')
    for sx, sy in [(1,1),(-1,1),(1,-1),(-1,-1)]:
        mx, my = c.x + sx*72, c.y + sy*112
        lattice_mast(M, mx, my, 46, 4.5, 'lgrey', 'grey')
        box(M, mx - sx*1.2, my - sy*1.2, 46, 8, 1.0, 5, 'white', math.atan2(-sy, -sx)+math.pi/2)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for n in (sys.argv[1:] or list(B)):
        M = Model(); B[n](M); M.scene().export(os.path.join(OUT, f'{n}.glb')); print('built', n)
