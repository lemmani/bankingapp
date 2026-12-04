import math,glob,json,numpy as np,shapely,pyarrow.parquet as pq
from PIL import Image
OUT='../data/'
import os;os.makedirs(OUT,exist_ok=True)
LAT0,LON0=8.48725,-13.23567
KX=111320*math.cos(math.radians(LAT0));KZ=110574
W,E,N,S=-13.302,-13.165,8.505,8.405
fx=lambda lon:(lon-LON0)*KX; fz=lambda lat:-(lat-LAT0)*KZ
X0,X1,Z0,Z1=fx(W),fx(E),fz(N),fz(S)
STEP=30
nx=int((X1-X0)//STEP)+1; nz=int((Z1-Z0)//STEP)+1
gx=X0+np.arange(nx)*STEP; gz=Z0+np.arange(nz)*STEP
GX,GZ=np.meshgrid(gx,gz)
LON=GX/KX+LON0; LAT=-GZ/KZ+LAT0
print('grid',nx,nz,round(X0),round(X1),round(Z0),round(Z1))
# elevation mosaic
z=14;tiles={}
for f in glob.glob('tiles/*.png'):
  x,y=map(int,os.path.basename(f)[:-4].split('_'));a=np.asarray(Image.open(f).convert('RGB')).astype(np.float64)
  tiles[(x,y)]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
xs=sorted({k[0] for k in tiles});ys=sorted({k[1] for k in tiles})
M=np.zeros((len(ys)*256,len(xs)*256))
for (x,y),a in tiles.items():M[(y-ys[0])*256:(y-ys[0]+1)*256,(x-xs[0])*256:(x-xs[0]+1)*256]=a
n=2**z
px=(LON+180)/360*n*256-xs[0]*256
py=(1-np.arcsinh(np.tan(np.radians(LAT)))/math.pi)/2*n*256-ys[0]*256
i0=np.floor(px).astype(int);j0=np.floor(py).astype(int);tx=px-i0;ty=py-j0
el=(M[j0,i0]*(1-tx)*(1-ty)+M[j0,i0+1]*tx*(1-ty)+M[j0+1,i0]*(1-tx)*ty+M[j0+1,i0+1]*tx*ty)
def R(n):return pq.read_table('ov/'+n+'.parquet').to_pylist()
G=lambda r:shapely.from_wkb(r['geometry'])
def P(g):  # to local metres
  return shapely.transform(g,lambda c:np.c_[(c[:,0]-LON0)*KX,-(c[:,1]-LAT0)*KZ])
land=[P(G(r)) for r in R('land') if r['class']=='land'][0]
water=[P(G(r)) for r in R('water') if r['subtype'] in('physical','ocean','lake','reservoir','pond') and G(r).geom_type in('Polygon','MultiPolygon')]
pts=shapely.points(GX.ravel(),GZ.ravel())
inl=shapely.contains(land,pts)
for w in water: inl&=~shapely.contains(w,pts)
for g in [P(G(r)) for r in R('land') if r['class']=='beach']: inl|=shapely.contains(g,pts)
cls=np.where(inl,1,0).astype(np.uint8)
def paint(polys,c):
  for g in polys:
    shapely.prepare(g);m=shapely.contains(g,pts)&inl;cls[m]=c
LC={'forest':2,'shrub':3,'grass':4,'barren':5,'crop':6,'wetland':7,'mangrove':7,'urban':12}
lc=R('land_cover')
for sub,c in LC.items(): paint([P(G(r)) for r in lc if r['subtype']==sub and G(r).geom_type!='Point'],c)
ld=R('land')
paint([P(G(r)) for r in ld if r['subtype']=='shrub' and G(r).geom_type!='Point'],3)
paint([P(G(r)) for r in ld if r['subtype']=='forest' and G(r).geom_type!='Point'],2)
paint([P(G(r)) for r in ld if r['subtype']=='wetland'],7)
paint([P(G(r)) for r in ld if r['class']=='beach'],8)
lu=R('land_use')
paint([P(G(r)) for r in lu if r['class'] in('park','golf_course','pitch','grass','stadium') or r['subtype'] in('park','golf','managed')],9)
paint([P(G(r)) for r in lu if r['subtype']=='cemetery'],10)
paint([P(G(r)) for r in lu if r['subtype']=='developed' and r['class']=='industrial'],11)
el=el.ravel();el=np.where(inl,np.maximum(el,2.5),np.minimum(el,-6.0))
L2=inl.reshape(nz,nx);nb=np.zeros_like(L2)
nb[1:]|=L2[:-1];nb[:-1]|=L2[1:];nb[:,1:]|=L2[:,:-1];nb[:,:-1]|=L2[:,1:]
el=np.where((~inl)&nb.ravel(),-1.0,el)
cls=cls.reshape(nz,nx)
print('elev max',el.max(),'land frac',inl.mean())
np.clip(np.round(el*10),-32000,32000).astype('<i2').tofile(OUT+'height.bin');cls.tofile(OUT+'class.bin')
# buildings
bt=pq.read_table('ov/building.parquet',columns=['geometry','num_floors','height']).to_pylist()
geoms=P(shapely.from_wkb([r['geometry'] for r in bt]))
area=shapely.area(geoms);ok=area>=12
env=shapely.oriented_envelope(geoms)
rows=[]
rng=np.random.default_rng(7)
for k in np.nonzero(ok)[0]:
  g=env[k];c=np.asarray(g.exterior.coords) if g.geom_type=='Polygon' else None
  if c is None or len(c)<5: continue
  cx,cz=c[:4].mean(0)
  if not(X0<cx<X1 and Z0<cz<Z1):continue
  e1=c[1]-c[0];e2=c[2]-c[1];w=np.hypot(*e1);d=np.hypot(*e2);ang=math.atan2(e1[1],e1[0])%math.pi
  r=bt[k];a=area[k]
  if r['height']:h=r['height']
  elif r['num_floors']:h=r['num_floors']*3.2
  else:
    f=1 if a<60 else (1+rng.integers(0,2) if a<150 else (2+rng.integers(0,2) if a<350 else 2+rng.integers(0,4)))
    dc=math.hypot(cx,cz)
    if dc<1300 and a>80:f+=rng.integers(0,3)
    h=f*3.2+0.6
  rows.append((round(cx),round(cz),min(255,round(w*2)),min(255,round(d*2)),round(ang/math.pi*255)%256,min(255,round(h*2))))
A=np.array(rows)
b=np.zeros(len(A),dtype=[('x','<i2'),('z','<i2'),('w','u1'),('d','u1'),('a','u1'),('h','u1')])
for i,k in enumerate(['x','z','w','d','a','h']):b[k]=A[:,i]
b.tofile(OUT+'buildings.bin');print('buildings',len(b))
# roads
RC={'trunk':0,'primary':1,'secondary':2,'tertiary':3,'unclassified':4,'residential':4,'service':5,'pedestrian':5}
sg=R('segment');buf=[];nseg=0
for r in sg:
  if r['subtype']!='road' or r['class'] not in RC:continue
  g=P(G(r));c=np.asarray(g.coords)
  m=(c[:,0]>X0)&(c[:,0]<X1)&(c[:,1]>Z0)&(c[:,1]<Z1)
  if m.sum()<2:continue
  c=c[m];c=np.round(c).astype('<i2')
  buf.append(np.array([RC[r['class']],len(c)],dtype='<i2'));buf.append(c.ravel());nseg+=1
np.concatenate(buf).astype('<i2').tofile(OUT+'roads.bin');print('roads',nseg)
# trees
tp=[P(G(r)) for r in ld if r['subtype']=='tree' and r['class']=='tree']
T=np.array([[p.x,p.y] for p in tp]);T=T[(T[:,0]>X0)&(T[:,0]<X1)&(T[:,1]>Z0)&(T[:,1]<Z1)]
np.round(T).astype('<i2').tofile(OUT+'trees.bin');print('trees',len(T))
# landmark polygons envelope info & elevations
def elev(lat,lon):
  i=int(round((fx(lon)-X0)/STEP));j=int(round((fz(lat)-Z0)/STEP));return el.reshape(nz,nx)[j,i]
for nm,lat,lon in[('LeicesterA',8.45613,-13.23012),('LeicesterB',8.44963,-13.22382),('SugarLoaf',8.42275,-13.23107),('Cape',8.4986,-13.2963),('Juba',8.44748,-13.27017)]:
  print(nm,round(elev(lat,lon)),inl.reshape(nz,nx)[int(round((fz(lat)-Z0)/STEP)),int(round((fx(lon)-X0)/STEP))])
json.dump({'x0':X0,'z0':Z0,'step':STEP,'nx':nx,'nz':nz},open(OUT+'meta.json','w'))
