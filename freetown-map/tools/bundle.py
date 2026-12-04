"""Write data/bundle.js: every data file in one script, so index.html also works when opened
straight from disk (file://), where browsers refuse fetch(). Re-run after changing data/."""
import json, os
D = os.path.join(os.path.dirname(__file__), '..', 'data')
NAMES = ['heightA.txt', 'classA.txt', 'heightB.txt', 'classB.txt', 'buildings.txt', 'roads.txt', 'trees.txt', 'venues.json', 'landmarks.json']
data = {n: open(os.path.join(D, n)).read().strip() for n in NAMES}
open(os.path.join(D, 'bundle.js'), 'w').write('window.FTDATA=' + json.dumps(data, separators=(',', ':')) + ';\n')
