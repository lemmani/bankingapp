import sys,os,time,pyarrow.dataset as ds,pyarrow.fs as fs,pyarrow.compute as pc,pyarrow.parquet as pq
from urllib.parse import urlparse
p=urlparse(os.environ['HTTPS_PROXY'])
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options={'scheme':'http','host':p.hostname,'port':p.port})
W,S,E,N=-13.31,8.39,-13.16,8.515
typ=sys.argv[1]; cols=sys.argv[2].split(',')
t=time.time()
d=ds.dataset(f'overturemaps-us-west-2/release/2026-11-18.0/{typ}',filesystem=s3,format='parquet')
f=(pc.field('bbox','xmin')<E)&(pc.field('bbox','xmax')>W)&(pc.field('bbox','ymin')<N)&(pc.field('bbox','ymax')>S)
tb=d.to_table(columns=cols,filter=f)
pq.write_table(tb,'ov/'+typ.split('=')[-1]+'.parquet')
print(typ,tb.num_rows,time.time()-t)
