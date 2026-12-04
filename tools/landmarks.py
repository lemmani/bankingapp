"""Locate every place in the app on OpenStreetMap-derived features (Overture Maps 2026-11-18.0).

usage: python3 landmarks.py <overture_dir> <out_json>
<overture_dir> holds building/land/land_use/infrastructure parquet files clipped to the peninsula
(see ov2.py). Overture's building, land, land_use and infrastructure themes carry OpenStreetMap
features; its place theme does not (it comes from other providers), so a place found only there
is written with confirmed=false and its marker is left as it was.
"""
import sys, json, math
import pyarrow.parquet as pq, shapely, numpy as np

LAT0, LON0 = 8.48725, -13.23567
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110574
P = lambda g: shapely.transform(g, lambda c: np.c_[(c[:, 0] - LON0) * KX, -(c[:, 1] - LAT0) * KZ])

# id -> (theme, exact OSM name) ; None = no OSM feature found for it
SEL = {
 'lumley': ('land', 'Lumbley Beach'), 'golf': ('land_use', 'Freetown Golf Club'),
 'stadium': ('land_use', 'Siaka Stevens Stadium'), 'amuse': ('land_use', 'Freetown Amusement Park'),
 'market': ('building', 'Big Market'), 'attouga': ('land_use', 'Attouga Stadium'),
 'leicester': ('building', 'SLBC Leicester Peak Transmitting Station'),
 'tacugama': ('infrastructure', 'Tacugama Chimpanzee Sanctuary'),
 'radisson': ('building', 'Radisson Blu Mammy Yoko Hotel'), 'bintumani': ('building', 'Bintumani Hotel'),
 'lead': ('building', 'The Lead Hotel'), 'cotton': ('land', 'The Cotton Tree'),
 'state': ('building', 'State House'), 'parliament': ('building', 'Parliament'),
 'cathedral': ('building', "St. George's Cathedral"), 'mosque': ('land_use', 'Free Town Central Mosque'),
 'fbc': ('building', 'Fourah Bay College'), 'quay': ('land_use', 'Queen Elizabeth II Quay'),
 'kissyferry': ('infrastructure', 'Kissi Ferry Terminal'), 'seacoach': ('infrastructure', 'Sea Coach Jetty'),
 'banana': ('land', 'Dublin Island'),
 'airport': ('building', 'Freetown International Airport'),
}
# the airport model is built at true size from these OSM features inside the aerodrome outline
AERODROME = 'Lungi International Airport'
AIR_BLD = ['Freetown International Airport', 'Lungi Old Terminal', 'Sky Handling Cargo Terminal']
# where an OSM feature is a large area, the model goes on a point inside it rather than its centroid
INSIDE = {'lumley': (8.47386, -13.28340), 'banana': (8.13730, -13.19240)}
# what the best non-OSM candidate is for places OSM does not have (reported, not used to move anything)
CAND = {
 'hq': 'Overture place "HQ Clubhouse Freetown" 8.47311,-13.28275',
 'chapter': 'Overture place "Chapter One SL" 8.47463,-13.28325',
 'kabbana': 'Overture place "Kabbana SL" 8.47463,-13.28325 (same point as Chapter One)',
 'aqua': 'none found; nearest OSM feature is "Hoverport" ferry terminal 8.49404,-13.29297',
 'kona': 'Overture place "The Kona" 8.48765,-13.28558',
 'sugarland': 'Overture place "Sugarland Beach" 8.42718,-13.28442',
 'countrylodge': 'Overture place "The Country Lodge Hotel" 8.45681,-13.25624',
 'swiss': 'Overture place "The Swiss Hotel Freetown" 8.46184,-13.26926',
 'view': 'Overture place "The View Hotel, Restaurant and Sky Lounge" 8.49041,-13.23532',
 'hello': 'Overture place "Hello Sierra Leone" 8.47999,-13.23619 (shares its point with "Cotton Tree Pharmacy")',
 'youyi': 'Overture place "Youyi Building" 8.47606,-13.24806; unnamed OSM commercial land use 32 m away',
 'theplace': 'Overture place "The Place at Tokeh Beach" 8.30990,-13.19381',
 'island': 'Overture place "Lakka Beach Island Resort" 8.39747,-13.26805',
 'oceanview': 'none at Sussex; Overture "OCEAN VIEW Resort HOTEL" 8.44912,-13.27906 is at Lumley, not Sussex',
 'francos': 'Overture place "Franco\'s Beach" 8.34734,-13.23197',
 'kent': 'OSM "Kent Beach Parking" 8.17531,-13.16278 (a car park, not a jetty)',
 'cape': 'no OSM lighthouse; OSM radar tower 8.49799,-13.29630 and "Cape Light House Jetty" 8.49821,-13.29563',
}

def main(src, out):
    feats = {}
    for theme in ('building', 'land', 'land_use', 'infrastructure'):
        want = {n for t, n in SEL.values() if t == theme}
        for r in pq.read_table(f'{src}/{theme}.parquet', columns=['id', 'names', 'geometry']).to_pylist():
            n = (r['names'] or {}).get('primary')
            if n in want:
                g = shapely.from_wkb(r['geometry'])
                k = (theme, n)
                if k not in feats or g.area > feats[k][1].area: feats[k] = (r['id'], g)
    res = {}
    for pid, key in SEL.items():
        oid, g = feats[key]
        gm = P(g)
        if pid in INSIDE:
            la, lo = INSIDE[pid]; pt = shapely.Point((lo - LON0) * KX, -(la - LAT0) * KZ)
            assert gm.buffer(1).contains(pt), pid
            c = pt
        else:
            c = gm.centroid
        e = {'id': pid, 'confirmed': True, 'src': f'OSM {key[0].replace("_", " ")} "{key[1]}" (Overture {oid})',
             'x': round(c.x, 1), 'z': round(c.y, 1)}
        e['lat'] = round(LAT0 - c.y / KZ, 6); e['lon'] = round(LON0 + c.x / KX, 6)
        if gm.geom_type in ('Polygon', 'MultiPolygon'):
            r = shapely.oriented_envelope(gm)
            q = np.array(r.exterior.coords)[:4]
            a, b = q[1] - q[0], q[2] - q[1]
            if np.hypot(*b) > np.hypot(*a): a, b = b, a
            e['rot'] = round(math.atan2(-a[1], a[0]), 4)       # three.js rotation.y that lines local +x up with the long side
            e['fp'] = [round(float(np.hypot(*a)), 1), round(float(np.hypot(*b)), 1)]
            if key[0] == 'building':   # outline in model space: rotated so +x is the long side, long side = 1
                L, t = e['fp'][0], e['rot']; ct, st = math.cos(t), math.sin(t)
                ring = shapely.simplify(gm, 0.6).exterior.coords[:-1]
                e['poly'] = [[round(((px - c.x) * ct - (pz - c.y) * st) / L, 4), round(((px - c.x) * st + (pz - c.y) * ct) / L, 4)] for px, pz in ring]
        res[pid] = e
    if 'airport' in res: res['airport'].update(airport(src, res['airport']))
    for pid, s in CAND.items():
        res[pid] = {'id': pid, 'confirmed': False, 'candidate': s}
    json.dump(res, open(out, 'w'), indent=0)
    for v in res.values(): print(v)

def airport(src, e):
    """Runway, taxiways, aprons and terminal outlines, in metres relative to the model centre (no rotation)."""
    cx, cz = e['x'], e['z']
    rel = lambda g: [[round(x - cx, 1), round(z - cz, 1)] for x, z in np.asarray(g.coords)]
    infra = pq.read_table(f'{src}/infrastructure.parquet', columns=['id', 'names', 'class', 'geometry']).to_pylist()
    aero = [shapely.from_wkb(r['geometry']) for r in infra if (r['names'] or {}).get('primary') == AERODROME][0]
    out = {'noRot': True, 'rot': 0, 'runway': [], 'taxi': [], 'apron': [], 'bld': [],
           'src': f'OSM building "Freetown International Airport" inside OSM aerodrome "{AERODROME}"'}
    for r in infra:
        g = shapely.from_wkb(r['geometry'])
        if not aero.contains(g.centroid): continue
        if r['class'] in ('runway', 'stopway') and g.geom_type == 'LineString': out['runway'].append(rel(P(g)))
        elif r['class'] == 'taxiway' and g.geom_type == 'LineString': out['taxi'].append(rel(P(g)))
        elif r['class'] == 'apron' and g.geom_type == 'Polygon': out['apron'].append(rel(shapely.simplify(P(g), 2).exterior))
    for r in pq.read_table(f'{src}/building.parquet', columns=['names', 'geometry']).to_pylist():
        n = (r['names'] or {}).get('primary')
        if n in AIR_BLD:
            g = shapely.from_wkb(r['geometry'])
            if aero.contains(g.centroid): out['bld'].append({'name': n, 'ring': rel(shapely.simplify(P(g), .6).exterior)[:-1]})
    # the airfield's own ground (the map grids stop south of it): the OSM aerodrome outline and a sandy edge 90 m wide
    am = shapely.simplify(P(aero), 15)
    out['aero'] = rel(am.exterior)[:-1]; out['shore'] = rel(shapely.simplify(am.buffer(90, quad_segs=4), 15).exterior)[:-1]
    return out

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
