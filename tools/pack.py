# Convert ../data/*.bin to base64 text (the artifact host serves .txt, not .bin)
import base64,glob,os
for f in glob.glob('../data/*.bin'):
  open(f[:-4]+'.txt','w').write(base64.b64encode(open(f,'rb').read()).decode());os.remove(f)
