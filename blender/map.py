"""Editable, geolocated planning model of the playable core. Run after geo/survey.mjs.
blender -b --factory-startup -P blender/map.py -- ../map.json ../Fayfa-Map.blend
"""
import bpy, bmesh, sys, json, math, random, collections
from pathlib import Path
from mathutils import Vector, Matrix
import numpy as np
src,dst=sys.argv[sys.argv.index('--')+1:][:2]
a=json.loads(Path(src).read_text(encoding='utf8'))
bpy.ops.wm.read_factory_settings(use_empty=True)
ctx=bpy.context
scene=ctx.scene
scene.name='Fayfa | 17.2605 N  43.1045 E'
scene.unit_settings.system='METRIC'
scene['latitude_origin']=a['LAT0']
scene['longitude_origin']=a['LON0']
scene['orientation']='X east, Y north, Z elevation in metres. Source terrain resampled every 8 m.'
scene['licence']='Building atlas / CC BY-NC 4.0 and OSM / ODbL. Read Sources in Text Editor.'
note=bpy.data.texts.new('Sources')
note.write("""FAYFA TRAILS  /  Spatial reference for the open world
Units in metres. X east, Y north, Z elevation relative to the Copernicus geoid.
Origin 17.2605 N 43.1045 E. Each grid interval represents 8 m of game terrain.
The model shows massing and road alignments. Buildings tagged GBA or OSM have
polygon outlines. The remaining sites show estimated volumes. Road ribbons
are plan references. High-frequency terrain, paving and facades are drawn
by the game. The market plan, park facilities and coffee walk are interpretations.
Do not use for navigation or surveying.

GlobalBuildingAtlas LoD1 (Zhu, Chen, Zhang, Shi & Wang 2025),
https://doi.org/10.14459/2025mp1782307 via Source Cooperative,
https://source.coop/tge-labs/globalbuildingatlas-lod1
Selected, reprojected and extruded. CC BY-NC 4.0, non-commercial use.
https://creativecommons.org/licenses/by-nc/4.0/
Roads, park boundaries, 8 buildings and places © OpenStreetMap contributors
https://www.openstreetmap.org/copyright (adapted, ODbL 1.0).
Modified Sentinel-2 and ESA WorldCover data. Relief derived from
Copernicus GLO-30. See bundled source for the complete credits.
""")
credits=Path(__file__).resolve().parent.parent/'assets/ACKNOWLEDGMENTS.md'
note.write('\n'+credits.read_text('utf8').split('## Mountain relief')[0])
def coll(n):
    x=bpy.data.collections.new(n)
    scene.collection.children.link(x)
    return x
terrain=coll('01  |  Mountain relief')
routes=coll('02  |  Roads and tracks')
plans=coll('03  |  OpenStreetMap building outlines')
extra=coll('04  |  Atlas footprints  •  CC BY-NC')
approx=coll('05  |  Estimated buildings')
facilities=coll('06  |  Parks and Al Nafiah')
pins=coll('07  |  Landmarks')
studio=coll('08  |  Cameras and sun')
market=coll('09  |  Al Nafiah  •  Paths, outlook and fig terrace')
garden=coll('10  |  Khawlani coffee walk')
def mat(name,c):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*c,1)
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*c,1)
    bs.inputs['Roughness'].default_value=.87
    return m
def make(name,collection,verts,faces,materials,ids=None):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    for m in materials: me.materials.append(m)
    if ids is not None:me.polygons.foreach_set('material_index',np.asarray(ids,dtype=np.int32))
    me.update()
    ob=bpy.data.objects.new(name,me)
    collection.objects.link(ob)
    return ob
g=a['grid']
S=g['step']
X,Z=g['hx'],g['hz']
nx=2*X//S+1
nz=2*Z//S+1
h=np.asarray(g['heights'],dtype=np.float32).reshape(nz,nx)
layout=a['market']
# Coarse DEM cells can bridge two separate landings. Cut back the terrain
# beneath the paving in the planning model only, keeping real stair heights.
def trim(x,z,y):
    i,j=math.floor((x+X)/S),math.floor((z+Z)/S)
    patch=h[j:j+2,i:i+2]
    np.minimum(patch,y-.16,out=patch)
for path in layout['lanes']+layout['stairs']:
    start,end=path['pts'] if 'pts' in path else (path['from'],path['to'])
    dx,dz=end[0]-start[0],end[1]-start[1]
    length=math.hypot(dx,dz)
    for t in np.linspace(0,1,1+math.ceil(length*2)):
        level=path['y'] if 'pts' in path else path['lo']+(path['hi']-path['lo'])*t
        for off in (0,path['w']/2+.2,-path['w']/2-.2):
            trim(start[0]+dx*t-dz*off/length,start[1]+dz*t+dx*off/length,level)
# Sample the interior as well as the perimeter so the coarse terrain
# cannot protrude through the long L-shaped slab or the lower court.
for sq in layout['squares']:
    poly=sq['poly']
    edges=list(zip(poly,poly[1:]+poly[:1]))
    for p,q in edges:
        for t in np.linspace(0,1,1+math.ceil(math.dist(p,q)/2)):
            trim(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,sq['y'])
    xs,zs=zip(*poly)
    for z in np.arange(min(zs)+1,max(zs),2):
        cuts=sorted(x0+(x1-x0)*(z-z0)/(z1-z0) for (x0,z0),(x1,z1) in edges if (z0>z)!=(z1>z))
        for left,right in zip(cuts[::2],cuts[1::2]):
            for x in np.arange(left,right,2):trim(x,z,sq['y'])
walk=a.get('coffee',[])
def pathpoint(p,offset):
    return p['x']+offset*p['nx'],p['z']+offset*p['nz']
def height(x,z):
    ix=min(nx-2,max(0,int((x+X)/S)))
    iz=min(nz-2,max(0,int((z+Z)/S)))
    u=(x+X)/S-ix
    v=(z+Z)/S-iz
    return float((h[iz,ix]*(1-u)+h[iz,ix+1]*u)*(1-v)+(h[iz+1,ix]*(1-u)+h[iz+1,ix+1]*u)*v)
# Lower only protruding patches of the coarse DEM along the curved walk.
for p in walk:
    for offset in (-p['width'],0,p['width']):
        x,z=pathpoint(p,offset)
        cut=height(x,z)-p['y']+.09
        if cut>0:
            i,j=math.floor((x+X)/S),math.floor((z+Z)/S)
            h[j:j+2,i:i+2]-=cut
soil=mat('Valley terraces',(.16,.24,.072))
yy,xx=np.indices((nz,nx))
coords=np.stack([xx*S-X,Z-yy*S,h],axis=-1).reshape(-1,3).astype(np.float32)
k=(yy[:-1,:-1]*nx+xx[:-1,:-1]).reshape(-1)
polys=np.stack([k,k+nx,k+nx+1,k+1],axis=1).astype(np.int32)
me=bpy.data.meshes.new('DEM / 8 m')
me.vertices.add(len(coords))
me.vertices.foreach_set('co',coords.ravel())
me.loops.add(polys.size)
me.loops.foreach_set('vertex_index',polys.ravel())
me.polygons.add(len(polys))
me.polygons.foreach_set('loop_start',np.arange(len(polys),dtype=np.int32)*4)
me.polygons.foreach_set('use_smooth',np.ones(len(polys),dtype=np.bool_))
me.update(calc_edges=True)
me.materials.append(soil)
ob=bpy.data.objects.new('Fayfa  •  4.8 × 5.12 km',me)
terrain.objects.link(ob)
masks=np.array(g['masks'],dtype=np.float32)/255
farm,worn,lush=masks.T
shade=(1+.06*np.sin(coords[:,2]*.87)*farm+.12*farm-.31*lush)[:,None]
cols=np.array([.163,.195,.074])[None,:]*(1-lush[:,None])+np.array([.058,.129,.039])[None,:]*lush[:,None]
cols=cols*(1-worn[:,None]*.6)+worn[:,None]*np.array([.124,.096,.064])[None,:]
rgba=np.c_[cols*shade,np.ones(len(cols))].astype(np.float32)
attr=me.color_attributes.new(name='Land cover',domain='POINT',type='FLOAT_COLOR')
attr.data.foreach_set('color',rgba.ravel())
node=soil.node_tree.nodes.new('ShaderNodeVertexColor')
node.layer_name='Land cover'
soil.node_tree.links.new(node.outputs[0],soil.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
roadmat=[mat('Basalt asphalt',(.056,.062,.069)),mat('Minor roads',(.131,.127,.12)),mat('Tracks',(.22,.15,.085))]
shoulder=mat('Road marking',(.91,.50,.071))
for cls,kind in enumerate(['Secondary','Tertiary','Residential','Unclassified','Living street','Service','Track']):
    verts=[];faces=[];ids=[]
    for road,width,line in a['roads']:
        if cls!=road:continue
        for j,(x,z,y) in enumerate(line):
            u,v,_=line[max(0,j-1)]
            t,w,_=line[min(len(line)-1,j+1)]
            dx=t-u;dz=w-v
            L=math.hypot(dx,dz) or 1
            base=len(verts)
            offsets=[-width,-width+.21,width-.21,width] if cls==0 else [-width,width]
            for off in offsets:
                verts.append((x-off*dz/L,-z-off*dx/L,y+.08))
            if j:
                for s in range(len(offsets)-1):
                    k=base+s
                    faces.append((k-len(offsets),k-len(offsets)+1,k+1,k))
                    ids.append(1 if cls==0 and s!=1 else 0)
    if verts:
        ob=make(kind,routes,verts,faces,[roadmat[0 if cls<2 else 1 if cls<6 else 2],shoulder],ids)
        ob['centreline']='Game XYZ (vertical drawing offset 0.08 m)'
        # Visible alignment guide even where the lower-resolution relief protrudes.
        ob.show_in_front=True
walls=[mat(n,c) for n,c in [('Limestone',(.66,.56,.41)),('Ivory',(.76,.72,.64)),('Ochre',(.54,.39,.25)),('Lime plaster',(.62,.59,.48)),('Granite',(.32,.29,.25)),('Roof',(.47,.43,.36)),('Shade',(.20,.092,.032)),('Plaza',(.39,.30,.21))]]
def prism(batch,ring,y0,y1,m,r):
    v,f,ids=batch
    area=sum(x*t-u*z for (x,z),(u,t) in zip(ring,ring[1:]+ring[:1]))
    if area<0:ring=ring[::-1]
    n=len(ring);base=len(v)
    v.extend([(x,-z,y) for y in (y0,y1) for x,z in ring])
    f.append(tuple(range(base,base+n)));ids.append(m)
    f.append(tuple(reversed(range(base+n,base+2*n))));ids.append(r)
    for j in range(n):
        k=(j+1)%n
        f.append((base+j,base+j+n,base+k+n,base+k));ids.append(m)
def rect(q,width,depth,u=0,v=0):
    co=math.cos(q['yaw']);si=math.sin(q['yaw'])
    return [(q['x']+co*(dx*width+u)+si*(dz*depth+v),q['z']-si*(dx*width+u)+co*(dz*depth+v)) for dx,dz in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]]
batches=collections.defaultdict(lambda:([],[],[]))
for q in a['homes']:
    ring=q.get('outline') or rect(q,q['w'],q['d'])
    origin=q['y']; top=origin+q.get('height',3.1*q['floors'])
    base=min([origin]+[height(x,z) for x,z in ring])-1.2
    if q.get('source'):
        src=q['source']
        batch=([],[],[])
        prism(batch,ring,base,top,q['id']%4,5)
        ob=make(src+'  /  '+str(q['ref']),plans if src=='OSM' else extra,*batch[:2],walls,batch[2])
        ob['height_m']=top-origin;ob['game_id']=q['id']
        ob['latitude']=a['LAT0']-q['z']/a['KZ'];ob['longitude']=a['LON0']+q['x']/a['KX']
    elif q.get('park'):
        batch=batches[q['park']]
        prism(batch,ring,base,origin+.14,4,7)
        prism(batch,rect(q,q['w']*.8,q['d']*.72),top-.22,top,6,6)
        for u in [-.33,.33]:
            for v in [-.29,.29]:
                prism(batch,rect(q,.32,.32,u*q['w'],v*q['d']),origin,top-.17,4,4)
    else:
        batch=batches['Hillside  %d  %d'%(q['x']//512,q['z']//512)]
        prism(batch,ring,base,top,q['id']%5,5)
        if q['w']>10:prism(batch,rect(q,2.9,3.4,.2*q['w'],-.17*q['d']),top,top+2.35,q['id']%5,5)
for q in a['shops']:
    ring=rect(q,q['w'],q['d'])
    base=min([q['y']-3.5]+[height(x,z)-1 for x,z in ring])
    prism(batches['Al Nafiah market'],ring,base,q['y']+3.65,4,2)
for name,(v,f,ids) in batches.items():
    make(name,approx if name.startswith('Hillside') else facilities,v,f,walls,ids)
# Each part of the market is grouped separately for editing or hiding.
palette=walls+[mat('Unfinished concrete',(.34,.33,.30)),mat('Rough timber',(.095,.049,.028)),
               mat('Faded clay plaster',(.47,.26,.19)),mat('Window recesses',(.045,.075,.082))]
decks=collections.defaultdict(lambda:([],[],[]))
def pave(name,ring,upper,finish=7):
    # A full-depth block meets the ground even below the last riser.
    lower=min([upper-.5]+[height(x,z)-1.5 for x,z in ring])
    prism(decks[name],ring,lower,upper,4,finish)
def block(name,x,z,w,d,base,top,finish,yaw=0):
    prism(decks[name],rect(dict(x=x,z=z,yaw=yaw),w,d),base,top,finish,finish)
def circle(x,z,r,n=14):
    return [(x+r*math.cos(math.tau*i/n),z+r*math.sin(math.tau*i/n)) for i in range(n)]

# Build in a local frame. The origin is on the paving, negative Blender Y
# points towards the street, and the complete entrance moves as one group.
def heritage_gate(lane):
    (ax,az),(bx,bz)=lane['pts']
    yaw=math.atan2(ax-bx,az-bz)
    root=bpy.data.objects.new('Al Nafiah  /  Heritage entrance',None)
    market.objects.link(root)
    root.empty_display_type='PLAIN_AXES'
    root.empty_display_size=.25
    root.location=(ax-1.5*math.sin(yaw),-az+1.5*math.cos(yaw),lane['y'])
    root.rotation_euler.z=yaw
    root['reference']='Market entrance based on visitor photograph. Dimensions interpreted in metres.'
    basalt=[mat('Basalt joint',(.032,.033,.034)),
            mat('Basalt ash',(.094,.091,.088)),mat('Basalt charcoal',(.063,.064,.068)),
            mat('Basalt grey',(.133,.129,.119)),mat('Basalt blue',(.073,.077,.086)),
            mat('White tesserae',(.73,.698,.615)),mat('Pale quartz',(.52,.524,.508))]
    wood=[mat('Dark beam',(.032,.019,.015)),mat('Bark',(.054,.025,.017)),
          mat('Weathered sapwood',(.143,.076,.045)),mat('Walnut plaque',(.071,.032,.022))]
    def part(label,batch,mats,x=0):
        ob=make(label,market,*batch[:2],mats,batch[2])
        ob.parent=root
        ob.location.x=x
        return ob
    for e in (-1,1):
        rand=random.Random(793+e)
        v,f,ids=batch=([],[],[])
        # A dark mortar core carries small staggered courses. Correlated
        # offsets along each joint keep the two neighbouring stones apart.
        def course(lo,hi,r,rows,n,white=False):
            prism(batch,circle(0,0,r-.017,40),lo,hi,0,0)
            pitch=math.tau/n
            for j in range(rows):
                bottom=lo+(hi-lo)*j/rows
                top=lo+(hi-lo)*(j+1)/rows
                phase=(.48*(j%2)+rand.uniform(-.12,.12))*pitch
                angles=[phase+(i+rand.uniform(-.14,.14))*pitch for i in range(n)]
                angles.append(angles[0]+math.tau)
                for a,b in zip(angles,angles[1:]):
                    tone=rand.choice([5,5,6]) if white else rand.choice([1,1,2,2,3,4])
                    radius=r-rand.uniform(0,.005)
                    start=len(v)
                    for rad,margin in ((r-.041,.015),(radius,.027)):
                        for t,z,sgn in ((a+margin*pitch,bottom,1),(b-margin*pitch,bottom,1),
                                        (b-margin*pitch,top,-1),(a+margin*pitch,top,-1)):
                            line=(0 if z==lo or z==hi else .014*math.sin(7*t+15*z))
                            v.append((rad*math.cos(t),rad*math.sin(t),z+line+sgn*rand.uniform(.002,.006)))
                    for face in ((0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
                        f.append(tuple(start+i for i in face))
                        ids.append(tone)
        course(0,.934,.427,6,17)
        course(.934,1.08,.44,2,29,True)
        course(1.08,4.23,.36,22,16)
        course(4.23,4.44,.379,2,27,True)
        course(4.44,4.56,.375,1,16)
        for low,high,r,tone in ((.902,.925,.441,5),(1.078,1.10,.443,2),
                                (4.194,4.222,.382,5),(4.429,4.458,.386,2)):
            prism(batch,circle(0,0,r,40),low,high,tone,tone)
        part('Basalt pier  /  '+('Left' if e<0 else 'Right'),batch,basalt,2.06*e)
    beam=([],[],[])
    prism(beam,[(-1.89,-.19),(1.89,-.19),(1.89,.19),(-1.89,.19)],3.42,4.04,0,0)
    ob=part('Entrance  /  Timber lintel',beam,wood)
    bevel=ob.modifiers.new('Soft beam edges','BEVEL')
    bevel.width=.022
    bevel.segments=2

    # Trace the asymmetric live edge with a closed Catmull-Rom profile.
    # The sidewall and the two chamfers are independent material bands.
    outline=[(-1.5,-.23),(-1.39,-.59),(-1.12,-.803),(-.66,-.714),
             (-.30,-.704),(.09,-.81),(.64,-.751),(1.16,-.687),
             (1.44,-.39),(1.49,.01),(1.36,.48),(1.09,.728),
             (.73,.79),(.45,.758),(.08,.71),(-.42,.81),
             (-.82,.64),(-1.21,.36)]
    curve=[]
    for j in range(len(outline)):
        p,q,r,s=[Vector(outline[i%len(outline)]) for i in (j-1,j,j+1,j+2)]
        for k in range(5):
            t=k/5
            curve.append(q+.5*t*((r-p)+t*((2*p-5*q+4*r-s)+t*(3*(q-r)+s-p))))
    x0,x1=min(p.x for p in curve),max(p.x for p in curve)
    z0,z1=min(p.y for p in curve),max(p.y for p in curve)
    v,f,ids=batch=([],[],[])
    n=len(curve)
    for j,(depth,sx,sz,tone) in enumerate([(.17,.98,.96,1),(.201,1,1,1),(.438,1,1,1),
                                            (.48,.956,.918,2),(.488,.93,.871,1)]):
        for x,z in curve:
            v.append((3*sx*((x-x0)/(x1-x0)-.5),-depth,4.01+1.62*sz*((z-z0)/(z1-z0)-.5)))
        if j:
            for i in range(n):
                a=(j-1)*n+i
                b=(j-1)*n+(i+1)%n
                f.append((a,b,b+n,a+n))
                ids.append(tone)
    f.extend([tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))])
    ids.extend([1,3])
    part('Entrance  /  Live-edge plaque',batch,wood)

    # Pre-shaped Arabic in visual order, converted to editable raised mesh
    # lettering. The saved file needs no installed or embedded system font.
    candidates=['C:/Windows/Fonts/tradbdo.ttf','C:/Windows/Fonts/arialbd.ttf',
                '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']
    face=next((p for p in candidates if Path(p).is_file()),None)
    if face:
        font=bpy.data.fonts.load(face)
        gold=mat('Entrance  /  Brushed brass',(.89,.54,.167))
        metal=gold.node_tree.nodes.get('Principled BSDF')
        metal.inputs['Metallic'].default_value=.45
        metal.inputs['Roughness'].default_value=.38
        for label,body,width,h,z in [('سوق','ﻕﻮﺳ',1.14,.405,4.342),
                                    ('النفيعة التراثي','ﻲﺛﺍﺮﺘﻟﺍ ﺔﻌﻴﻔﻨﻟﺍ',2.36,.45,3.774)]:
            txt=bpy.data.curves.new(label,type='FONT')
            txt.body=body
            txt.font=font
            txt.resolution_u=5
            txt.extrude=.021
            obj=bpy.data.objects.new(label,txt)
            market.objects.link(obj)
            ctx.view_layer.update()
            lettering=bpy.data.meshes.new_from_object(obj.evaluated_get(ctx.evaluated_depsgraph_get()))
            bpy.data.objects.remove(obj,do_unlink=True)
            bpy.data.curves.remove(txt)
            if not lettering.vertices:
                bpy.data.meshes.remove(lettering)
                continue
            xs=[v.co.x for v in lettering.vertices]
            ys=[v.co.y for v in lettering.vertices]
            dx,dy=max(xs)-min(xs),max(ys)-min(ys)
            cx,cy=min(xs)+dx/2,min(ys)+dy/2
            for v in lettering.vertices:
                x,t,d=v.co
                v.co=((x-cx)*width/dx,-.508-d,z+(t-cy)*h/dy)
            lettering.materials.append(gold)
            lettering.update()
            ob=bpy.data.objects.new(label,lettering)
            market.objects.link(ob)
            ob.parent=root
        bpy.data.fonts.remove(font)
    return root

entrance=heritage_gate(layout['lanes'][0])
ends={tuple(p) for s in layout['stairs'] for p in (s['from'],s['to'])}
# The upper lane has a square end spanning both the stair and side ramp.
ends.add(tuple(layout['lanes'][4]['pts'][1]))
for path in layout['lanes']:
    (x,z),(u,v)=path['pts']
    yaw=math.atan2(u-x,v-z)
    centre=dict(x=(x+u)/2,z=(z+v)/2,yaw=yaw)
    w=path['w']+.4
    pave('Stone lanes',rect(centre,w,math.hypot(u-x,v-z)),path['y'])
    for p in path['pts']:
        if tuple(p) not in ends:
            pave('Stone lanes',circle(*p,w/2),path['y']-.012)
            ends.add(tuple(p))
for index,s in enumerate(layout['stairs']):
    x,z=s['from']
    dx,dz=s['to'][0]-x,s['to'][1]-z
    yaw=math.atan2(dx,dz)
    run=math.hypot(dx,dz)/s['n']
    for j in range(s['n']):
        t=(j+.5)/s['n']
        centre=dict(x=x+dx*t,z=z+dz*t,yaw=yaw)
        pave('Stone stairs %02d'%(index+1),rect(centre,s['w']+.14,run+.005),
             s['lo']+(j+1)*s['rise'],5 if j%2 else 3)
areas={s['name']:s for s in layout['squares']}
plaza,outlook,court=areas['square'],areas['lookout'],areas['taifCourt']
pave('Fig square',plaza['poly'],plaza['y']+.003)
pave('Bayt Al Taif  /  Courtyard',court['poly'],court['y']+.003)

# Keep the four risers clear beside a separate sloping stone surface.
def pad(q):
    return [(q[x],q[z]) for x,z in [('x0','z0'),('x1','z0'),('x1','z1'),('x0','z1')]]
ramp=layout['sideRamp']
wedge=decks['Bayt Al Taif  /  Side ramp']
prism(wedge,pad(ramp),ramp['lo']-.6,ramp['lo'],4,5)
for i in range(4,8):
    x,z,_=wedge[0][i]
    wedge[0][i]=(x,z,ramp['hi'] if x==ramp['x1'] else ramp['lo'])
for step in layout['seatSteps']:
    pave('Bayt Al Taif  /  Seating platform',pad(step),court['y']+step['h'])
for i,bench in enumerate(layout['taifSeats']):
    seat=decks['Bayt Al Taif  /  Bench %02d'%(i+1)]
    y=court['y']+bench['lift']
    w=bench['width']
    for offset in (-.4*w,.4*w):
        for v in (-.27,.27):
            prism(seat,rect(bench,.08,.08,offset,v),y,y+(.95 if v<0 else .435),9,9)
    for j in range(4):
        prism(seat,rect(bench,w,.125,0,.236-j*.139),y+.435,y+.469,6,6)
    for slat in (.535,.713,.891):
        prism(seat,rect(bench,w,.051,0,-.211),y+slat,y+slat+.088,6,6)

# Four upper rooms project above the covered lane.
for shop in a['shops']:
    if not shop.get('covered'):continue
    roof=decks['Covered gallery  /  Upper rooms']
    y=shop['y']
    depth=shop['d']-.117+1.25
    ring=rect(shop,shop['w']-.004,depth,0,(shop['d']-depth)/2+1.25)
    prism(roof,ring,y+3.254,y+6.265,2,5)
    prism(roof,ring,y+6.265,y+6.404,1,1)
    prism(roof,rect(shop,1.12, .098,0,shop['d']/2+1.26),y+4.39,y+5.62,6,6)

# Keep the house separate from the surrounding market and the mapped homes.
# Set its editable origin on the landing, with the door facing local +z.
def taif_house(site):
    w,d,H=site['w'],site['d'],site['height']
    y=site['y']
    parts=([],[],[])
    mats=palette+[mat('Ochre plaster',(.49,.31,.165)),mat('Slate base',(.15,.14,.13))]
    outline=site['outline']
    base=min([y-.6]+[height(x,z)-1 for x,z in outline])
    prism(parts,outline,base,y+.71,13,13)
    prism(parts,outline,y+.71,y+H-.19,12,5)
    def detail(u,v,width,depth,bottom,top,finish):
        prism(parts,rect(site,width,depth,u,v),y+bottom,y+top,finish,finish)
    detail(0,0,w+.16,d+.16,H-.19,H,1)
    for level in (3.12,6.22):
        detail(0,0,w+.08,d+.08,level,level+.098,3)
    detail(0,d/2,1.65,.14,.005,2.48,1)
    detail(0,d/2+.075,1.39,.055,.008,2.30,6)
    detail(0,d/2+.105,.036,.032,.008,2.30,9)
    for level in (0,3.12,6.22):
        for side in (-1,1):
            for offset in (-.31,0,.31):
                if not level and not offset and side==1:continue
                for width,depth,shift,low,high,tint in ((1.07,.102,.024,.91,2.39,1),(.84,.052,.083,1.04,2.27,11)):
                    detail(w*offset,side*(d/2+shift),width,depth,level+low,level+high,tint)
                    if offset:
                        detail(side*(w/2+shift),d*offset,depth,width,level+low,level+high,tint)
    verts,faces,ids=parts
    origin=Vector((site['x'],-site['z'],y))
    local=Matrix.Rotation(-site['yaw'],3,'Z')
    obj=make('بيت الطايف  /  Bayt Al Taif',market,[local@(Vector(p)-origin) for p in verts],faces,mats,ids)
    obj.location=origin
    obj.rotation_euler.z=site['yaw']
    obj['height_m']=H
    obj['latitude']=a['LAT0']-site['z']/a['KZ']
    obj['longitude']=a['LON0']+site['x']/a['KX']
    obj['source']='Interpretation of the house beside the market landing.'
taif_house(layout['taif'])

deck='Outlook  /  Open timber frame'
pave(deck,outlook['poly'],outlook['y']+.003,8)
y=outlook['y']
# Inset each orthogonal edge, including the inside corner of the L.
ring=list(map(Vector,outlook['poly']))
normals=[]
for p,q in zip(ring,ring[1:]+ring[:1]):
    delta=(q-p).normalized()
    normals.append(Vector((-delta.y,delta.x)))
rim=[p+.155*(normals[i-1]+normals[i]) for i,p in enumerate(ring)]
posts=set()
def frame(p,q):
    delta=q-p
    length=delta.length
    if length<.18:return
    yaw=math.atan2(-delta.y,delta.x)
    bays=math.ceil(length/2.65)
    for i in range(bays+1):
        x,z=p.lerp(q,i/bays)
        key=(round(x,3),round(z,3))
        if key in posts:continue
        posts.add(key)
        block(deck,x,z,.17,.17,y,y+3.05+.079*((len(posts)*3)%7),9,yaw)
    x,z=p.lerp(q,.5)
    for level in (.98,2.73):
        block(deck,x,z,length,.105,y+level,y+level+.14,6,yaw)
    for i in range(bays):
        x,z=p.lerp(q,(i+.5)/bays)
        rows=(i+len(posts))%5+1
        block(deck,x,z,length/bays-.018,.064,y+.045,y+.045+.16*rows,9,yaw)
north,shoulder,elbow,east,south,west=rim
for p,q in [(north,shoulder),(shoulder,elbow),(elbow,east),(south,west),(west,north)]:
    frame(p,q)
# Match the east opening of the timber fence in unfinished.mjs.
frame(east,Vector((east.x,85.35-1.79)))
frame(Vector((south.x,85.35+1.79)),south)
fig=layout['tree']
seat='Roof terrace  /  Street shops and landing'
y=plaza['y']
roof=fig['y']
terrace=layout['terrace']
flight=layout['flight']
# Leave a collar around the living trunk. Under the deck the footway
# remains open behind the counter, with timber posts carrying the edges.
figcentre=Vector((fig['x'],fig['z']))
def collar(p):
    return tuple(figcentre+(Vector(p)-figcentre).normalized()*1.24)
for p,q in zip(terrace,terrace[1:]+terrace[:1]):
    n=math.ceil(math.dist(p,q)/1.42)
    for i in range(n):
        start=tuple(Vector(p).lerp(Vector(q),i/n))
        end=tuple(Vector(p).lerp(Vector(q),(i+1)/n))
        prism(decks[seat],[start,end,collar(end),collar(start)],roof-.36,roof,6,7)
for x,z in [(-5.76,82.28),(-5.48,86.35),(2.7,81.2),(2.68,86.23),(-2.42,81.2)]:
    block(seat,x,z,.27,.27,y-.42,roof-.36,9)
    block(seat,x,z,.39,.39,y-.2,y+.38,4)
block(seat,-1.33,82.45,4.8,1.45,y-.32,roof-.36,4)
block(seat,-1.33,81.7,3.95,.11,y+1.03,y+2.51,11)
for level in (1.04,2.46):
    block(seat,-1.33,81.58,4.32,.36,y+level,y+level+.105,6)
step=flight['run']/flight['n']
for j in range(flight['n']):
    block(seat,flight['x'],flight['z']+step*(j+.5),flight['w'],step+.002,
          y-.16,y+(roof-y)*(j+1)/flight['n'],5)
landing=flight['z']+flight['run']
block(seat,flight['x'],landing+.48,flight['w'],.96,y-.16,roof,5)
for j in range(8):
    block(seat,-3.76+.97*j,81.07,.092,.092,roof,roof+1.01,6)
for level in (.39,.93):
    block(seat,-.35,81.07,6.9,.084,roof+level,roof+level+.085,6)
back=min(a['shops'],key=lambda q:math.hypot(q['x']+8.3,q['z']-74.9))
if math.hypot(back['x']+8.3,back['z']-74.9)<.75:
    rooms='Pink upper rooms  /  North of passage'
    w,d=back['w'],back['d']
    def room(u,v,width,depth,lo,hi,tone):
        prism(decks[rooms],rect(back,width,depth,u,v),back['y']+lo,back['y']+hi,tone,tone)
    room(0,0,w,d,3.65,10.17,10)
    for level in (4,7.05,10.17):
        room(0,0,w+.29,d+.29,level,level+.18,1)
        if level<10:
            for dx in (-w*.24,w*.24):
                room(dx,d/2+.03,1.14,.09,level+.88,level+2.33,11)
    prism(decks[rooms],circle(back['x']+.66,back['z']-.7,.76),back['y']+10.35,back['y']+11.69,1,1)
for name,(v,f,ids) in decks.items():
    make(name,market,v,f,palette,ids)

# Broad fig crown with a cluster of fused stems. Coordinates are local
# to the terrace so the whole tree can be repositioned as a single object.
bm=bmesh.new()
randomiser=random.Random(3331)
def limb(p,q,r,t):
    delta=q-p
    align=delta.to_track_quat('Z','Y').to_matrix().to_4x4()
    bmesh.ops.create_cone(bm,cap_ends=True,segments=7,radius1=r,radius2=t,
        depth=delta.length,matrix=Matrix.Translation((p+q)*.5)@align)
def leaves(origin,r,index):
    result=bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1)
    for vert in result['verts']:
        x,y,z=vert.co
        vert.co=origin+Vector((x,y*.91,z*.69))*r*randomiser.uniform(.88,1.12)
        for face in vert.link_faces: face.material_index=index
# Blender Y points north. The street base is slightly offset from the
# crown centre. Buttress roots fan along the paving, not out of the roof.
street=Vector((-1.85-fig['x'],fig['z']-83.72,plaza['y']-roof))
rootflare=street+Vector((0,0,.47))
heart=street.lerp(Vector((0,0,0)),.63)
limb(street-Vector((0,0,.12)),heart,.84,.72)
limb(heart,Vector((0,0,.58)),.72,.84)
for i in range(9):
    angle=i*math.tau/9
    out=Vector((math.cos(angle),math.sin(angle),0))
    foot=out*.88+Vector((0,0,.06))
    buttress=rootflare+out*.69
    ridge=heart+out*.61
    knee=street+out*1.25+Vector((0,0,.19))
    tiproot=street+out*(1.95+.18*math.sin(i*4))+Vector((0,0,-.02))
    limb(tiproot,knee,.06,.22)
    limb(knee,buttress,.22,.4)
    limb(buttress,ridge,.41,.28)
    limb(ridge,foot,.28,.48)
    waist=out*.54+Vector((0,0,1.43))
    fork=out*1.25+Vector((0,0,3.33))
    limb(foot,waist,.73,.55)
    limb(waist,fork,.55,.36)
    tip=out*randomiser.uniform(4.6,6.5)+Vector((0,0,randomiser.uniform(5.5,7.65)))
    limb(fork,tip,.35,.13)
    leaves(tip,randomiser.uniform(2.13,2.95),1+i%3)
    leaves(fork.lerp(tip,.41)+Vector((0,0,1.18)),2.46,1+(i+1)%3)
leaves(Vector((0,0,7.52)),3.02,3)
figmesh=bpy.data.meshes.new('Old fig')
for m in (walls[6],mat('Fig shade',(.045,.11,.025)),mat('Fig boughs',(.085,.17,.032)),
          mat('Fig tips',(.124,.223,.047))):figmesh.materials.append(m)
bm.to_mesh(figmesh)
bm.free()
ob=bpy.data.objects.new('Al Talqah  /  Ficus vasta',figmesh)
ob.location=(fig['x'],-fig['z'],roof)
market.objects.link(ob)

if walk:
    # One continuous ribbon with two pale edge courses. The underside
    # extends into the ground, so it stays connected across bench faces.
    verts,faces,ids=[],[],[]
    for p in walk:
        w=p['width']
        edge=[pathpoint(p,d) for d in (-w,-w+.14,w-.14,w)]
        prev=len(verts)-6
        verts.extend((x,-z,p['y']) for x,z in edge)
        for x,z in (edge[0],edge[-1]):
            verts.append((x,-z,min(p['y']-.36,height(x,z)-.68)))
        if prev>=0:
            for j in range(3):
                k=prev+j
                faces.append((k,k+1,k+7,k+6))
                ids.append(0 if j==1 else 1)
            for j,k in ((4,0),(3,5),(5,4)):
                faces.append((prev+j,prev+k,prev+k+6,prev+j+6))
                ids.append(2)
    last=len(verts)-6
    faces.extend([(5,3,2,1,0,4), tuple(last+j for j in (4,0,1,2,3,5))])
    ids.extend([2,2])
    if (walk[1]['x']-walk[0]['x'])*walk[0]['nz'] < (walk[1]['z']-walk[0]['z'])*walk[0]['nx']:
        faces=[f[::-1] for f in faces]
    ob=make('Concrete footway',garden,verts,faces,[palette[8],walls[3],walls[4]],ids)
    ob['length_m']=walk[-1]['dist']
    # Use a few representative rows at planning scale. Keep the path
    # and nearby homesteads clear, including at the hairpin turns.
    crop=([],[],[])
    foliage=[walls[6],mat('Mature coffee',(.039,.132,.027)),
             mat('New growth',(.106,.234,.058)),mat('Cherries',(.55,.036,.008))]
    sites=[]
    rng=random.Random(271083)
    west,east=min(p['x'] for p in walk),max(p['x'] for p in walk)
    north,south=min(p['z'] for p in walk),max(p['z'] for p in walk)
    def nearby(x,z,r):
        return west-r<x<east+r and north-r<z<south+r
    homes=[q for q in a['homes'] if nearby(q['x'],q['z'],8+math.hypot(q['w'],q['d'])/2)]
    roadpoints=[(x,z,w+2.2) for _,w,line in a['roads'] for x,z,_ in line if nearby(x,z,w+8)]
    def bough(x,z,y,width,depth,h,tone):
        points,faces,tones=crop
        prev=None
        for j,(e,r) in enumerate(((0,.39),(.39,1),(.81,.81),(1,.22))):
            ring=[]
            for i in range(7):
                theta=math.tau*i/7
                d=r*rng.uniform(.84,1.08)
                ring.append(len(points))
                points.append((x+width*d*math.cos(theta),-z+depth*d*math.sin(theta),
                               y+h*(e+rng.uniform(-.04,.04))))
            if prev is None:
                faces.append(tuple(reversed(ring)));tones.append(tone)
            else:
                for k in range(7):
                    faces.append((prev[k-1],prev[k],ring[k],ring[k-1]))
                    tones.append(tone)
            prev=ring
        faces.append(tuple(ring));tones.append(tone)
    for flank in (-1,1):
        for spacing in (2.42,4.67):
            previous=0
            for p in walk:
                if p['dist']<7 or p['dist']-previous<2.55:continue
                previous=p['dist']
                x,z=pathpoint(p,flank*(spacing+rng.uniform(-.13,.13)))
                if any((q['x']-x)**2+(q['z']-z)**2<(q['width']+1.12)**2 for q in walk):continue
                if any((u-x)**2+(v-z)**2<1.77**2 for u,v in sites):continue
                if any((u-x)**2+(v-z)**2<r*r for u,v,r in roadpoints):continue
                if any(math.hypot(q['x']-x,q['z']-z)<2+math.hypot(q['w'],q['d'])/2 for q in homes):continue
                sites.append((x,z))
                y=height(x,z)
                size=rng.uniform(.81,1.18)
                prism(crop,circle(x,z,.066,5),y-.48,y+size*.71,0,0)
                bough(x,z,y+.28*size,.62*size,.59*size,.85*size,1)
                bough(x+.08,z+.06,y+.82*size,.45*size,.45*size,.63*size,2)
                bough(x-.42*size,z-.29*size,y+.65*size,.082,.075,.135,3)
    if sites:
        ob=make('Coffee rows',garden,*crop[:2],foliage,crop[2])
        ob['schematic_bushes']=len(sites)
    scene['coffee_walk_m']=walk[-1]['dist']
for q in a['landmarks']:
    ob=bpy.data.objects.new(q['name'],None)
    ob.empty_display_type='CIRCLE';ob.empty_display_size=17;ob.show_name=True
    ob.location=(q['x'],-q['z'],height(q['x'],q['z'])+26)
    pins.objects.link(ob)
def camera(name,loc,target,lens):
    cam=bpy.data.cameras.new(name);cam.clip_end=50000;cam.clip_start=1;cam.lens=lens
    o=bpy.data.objects.new(name,cam);studio.objects.link(o)
    o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    return o
scene.camera=camera('From the southwest',(-4350,-5700,5230),(0,0,1250),34)
camera('Bardan',(550,-2490,1310),(842,-2200,1093),48)
camera('Al Nafiah',(240,-380,1835),(20,-83,1620),48)
ctx.view_layer.update()
gate_camera=camera('Al Nafiah  /  Street at the gate',entrance.matrix_world@Vector((.19,-7.2,1.61)),
                   entrance.matrix_world@Vector((0,0,2.46)),31)
gate_camera.data.clip_start=.1
if walk:
    p=walk[len(walk)//2]
    camera('Khawlani walk',(p['x']+36,-p['z']-71,p['y']+73),(p['x'],-p['z'],p['y']),44)
sun=bpy.data.lights.new('Late afternoon','SUN');sun.energy=3.35;sun.angle=.08;sun.color=(1,.88,.72)
o=bpy.data.objects.new('Late afternoon',sun);studio.objects.link(o)
o.rotation_euler=(.7,-.59,-.12)
scene.world=bpy.data.worlds.new('Mountain air')
scene.world.color=(.32,.46,.68)
scene.render.engine='BLENDER_EEVEE'
scene.render.resolution_x=1600;scene.render.resolution_y=1000
scene.render.resolution_percentage=100
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active
            sp.clip_start=1;sp.clip_end=50000
            sp.overlay.show_overlays=False
            sp.shading.type='SOLID';sp.shading.color_type='MATERIAL'
            sp.shading.show_cavity=True;sp.shading.cavity_type='BOTH'
            v=sp.region_3d
            v.view_location=(0,0,1200);v.view_distance=6800
            v.view_rotation=scene.camera.rotation_euler.to_quaternion();v.view_perspective='PERSP'
scene['buildings']=len(a['homes'])
scene['roads']=len(a['roads'])
scene['landmarks']=len(a['landmarks'])
ctx.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path(dst).resolve()),compress=True)
print('FAYFA',scene['buildings'],scene['roads'],scene['landmarks'],len(me.vertices))

