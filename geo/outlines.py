"""Create separate layers without rewriting fayfa.bin. Run in project root.
First run node geo/survey.mjs ../original.json then supply the path to
e040_n20_e045_n15.parquet and the survey JSON on the command line.
Requires shapely 2.1+ and duckdb 2. Source and licenses in assets/ACKNOWLEDGMENTS.md.
"""
from pathlib import Path
from math import cos,sin,atan2,hypot
import json,sys,collections
import shapely as S
from shapely.geometry.polygon import orient
import duckdb
data=json.loads(Path(sys.argv[2]).read_text('utf8'))
def local(x,y):
    return (round((x-data['LON0'])*data['KX'],3),round((data['LAT0']-y)*data['KZ'],3))
def box(h):
    c,s=cos(h['yaw']),sin(h['yaw'])
    return S.Polygon([(h['x']+c*u*h['w']/2+s*v*h['d']/2,h['z']-s*u*h['w']/2+c*v*h['d']/2) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]])
def dims(p):
    bb=p.minimum_rotated_rectangle
    q=list(bb.exterior.coords)
    a,b=max(zip(q,q[1:]),key=lambda e:hypot(e[0][0]-e[1][0],e[0][1]-e[1][1]))
    x,z=bb.centroid.coords[0]
    w=hypot(a[0]-b[0],a[1]-b[1])
    return dict(x=round(x,4),z=round(z,4),w=round(w,4),d=round(bb.area/w,4),yaw=round(atan2(a[1]-b[1],b[0]-a[0]),7))
roads=[S.LineString([(x,z) for x,z,y in path]) for cls,r,path in data['roads']]
road_index=S.STRtree(roads)
original=data['homes']
envelopes=[box(h) for h in original]
tree=S.STRtree(envelopes)
def road_gap(b):
    return min([100]+[b.distance(roads[i])-data['roads'][i][1] for i in road_index.query(b,predicate='dwithin',distance=9)])
def rounded(poly):
    return [[round(x,3),round(y,3)] for x,y in orient(poly,1.0).exterior.coords[:-1]]
osm=[]
for feat in json.loads(Path('geo/osm_features.geojson').read_text('utf8'))['features']:
    prop=feat['properties']
    if 'building' not in prop or feat['geometry']['type']!='Polygon':continue
    shape=S.Polygon([local(*xy) for xy in feat['geometry']['coordinates'][0]])
    # Match by proximity, not by order in the source file.
    nearest=min((h for h in original if h.get('mapped')),key=lambda h: shape.centroid.distance(S.Point(h['x'],h['z'])))
    d=shape.centroid.distance(S.Point(nearest['x'],nearest['z']))
    if d>5: continue
    h=dims(shape)
    if road_gap(box(h))<.86: continue
    osm.append(dict(**h,id=nearest['id'],ref=prop['osm_id'],height=float(prop.get('height',nearest['floors']*3.1)),floors=nearest['floors'],outline=rounded(shape),source='OSM',mapped=True))
print('OSM',len(osm),[r['id'] for r in osm])
def save(name,entries,credit):
    Path('assets/world/'+name+'.mjs').write_text('// '+credit+'\nexport default [\n'+',\n'.join(json.dumps(h,separators=(',',':')) for h in entries)+'\n]\n','utf8')
save('mapped',osm,'© OpenStreetMap contributors, ODbL 1.0. Reprojected from geo/osm_features.geojson.')
con=duckdb.connect(':memory:')
results=con.execute("""select id,height,geometry from read_parquet(?) where source='ours2' and
  bbox.xmin>43.0819 and bbox.xmax<43.1271 and bbox.ymin>17.23735 and bbox.ymax<17.28366 order by id""",[sys.argv[1]]).fetchall()
# Retain one-to-one refinements and new detections on empty land. Never delete a home.
stats=collections.Counter()
accepted=[]
protected=[box(h) for h in osm]
assigned=set()
for key,height,geo in sorted(results,key=lambda r:-S.from_wkb(r[2]).area):
    p=S.Polygon([local(*xy) for xy in S.from_wkb(geo).exterior.coords])
    if not p.is_valid or p.area<15 or p.area>2000 or len(p.exterior.coords)<5 or height<1.35:
        stats['noise']+=1; continue
    h=dims(p)
    b=box(h)
    x,z,w,d=h['x'],h['z'],h['w'],h['d']
    radius=hypot(w,d)/2
    if abs(x)+radius>=2309 or abs(z)+radius>=2469 or hypot(x-8,z-80)<90+radius or w>49 or d<3 or p.area/b.area<.51:
        stats['edge or uncertain']+=1; continue
    if road_gap(b)<1.55:stats['roads']+=1; continue
    near=[i for i in tree.query(b,predicate='dwithin',distance=.55)]
    if len(near)>1 or any(b.distance(old)<.55 for old in protected): stats['multiple']+=1;continue
    if near:
        i=near[0]
        old=original[i]
        if old['id'] in assigned or old.get('mapped') or old.get('tone') or hypot(old['x']-x,old['z']-z)>10 or p.intersection(envelopes[i]).area < .24*min(envelopes[i].area,p.area):
            stats['protected or ambiguous']+=1;continue
        id=old['id']
        stats['refined']+=1
    else:
        id=100000+int(key)
        stats['new']+=1
    assigned.add(id)
    # Heights below a single floor are often underestimated on steep slopes.
    height=max(2.8,round(height,2))
    accepted.append(dict(**h,id=id,ref=key,height=height,floors=max(1,round(height/3.1)),outline=rounded(p),source='GBA'))
    protected.append(b)
save('atlas',accepted,'Zhu et al. 2025, GlobalBuildingAtlas LoD1 via Source Cooperative. CC BY-NC 4.0. See assets/ACKNOWLEDGMENTS.md.')
print(len(results),stats,'included',len(accepted))

