import json,math,numpy as np,shapely,pyarrow.parquet as pq
LAT0,LON0=8.48725,-13.23567;KX=111320*math.cos(math.radians(LAT0));KZ=110574
P=lambda g:shapely.transform(g,lambda c:np.c_[(c[:,0]-LON0)*KX,-(c[:,1]-LAT0)*KZ])
want={'stadium':('land_use','Siaka Stevens Stadium'),'golf':('land_use','Freetown Golf Club'),'amuse':('land_use','Freetown Amusement Park'),'fbc':('land_use','Fourah Bay College'),'quay':('land_use','Queen Elizabeth II Quay'),'attouga':('land_use','Attouga Stadium'),'lumley':('land','Lumbley Beach')}
out={}
for k,(f,n) in want.items():
  gs=[P(shapely.from_wkb(r['geometry'])) for r in pq.read_table('ov/'+f+'.parquet').to_pylist() if (r['names'] or {}).get('primary')==n and shapely.from_wkb(r['geometry']).geom_type=='Polygon']
  out[k]=[[[round(x),round(z)] for x,z in g.simplify(3).exterior.coords] for g in gs]
  if k=='stadium':
    e=shapely.oriented_envelope(gs[0]);c=np.asarray(e.exterior.coords);print('stadium env',c[:4].mean(0),np.hypot(*(c[1]-c[0])),np.hypot(*(c[2]-c[1])),math.degrees(math.atan2(*(c[1]-c[0])[::-1])))
  print(k,len(gs),[len(p) for p in out[k]])
json.dump(out,open('../data/venues.json','w'),separators=(',',':'))
# drop buildings inside stadium
D='../data/buildings.bin'
dt=[('x','<i2'),('z','<i2'),('w','u1'),('d','u1'),('a','u1'),('h','u1')];b=np.fromfile(D,dt)
st=shapely.Polygon(out['stadium'][0]).buffer(5);m=shapely.contains_xy(st,b['x'].astype(float),b['z'].astype(float))
print('drop',m.sum());b[~m].tofile(D)
