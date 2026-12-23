"""Regenerate with blender -b --factory-startup --python blender/wheels.py.

The tyre and split spokes are edited here in metres around the X axle.
The three complete wheels in Wheels.blend share the same tyre. The barrel,
disc and centre in the preview are guides for the game's animated components.
"""
import base64
import json
import struct
from math import cos, sin, tau, pi, radians
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "blender"
OUT.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.length_unit = "MILLIMETERS"
scene.render.engine = "CYCLES"
scene.cycles.samples = 16
scene.cycles.use_denoising = True
scene.world = bpy.data.worlds.new("Studio")
scene.world.color = (0.36, 0.39, 0.45)
scene.render.resolution_x = 1600
scene.render.resolution_y = 640
scene.render.resolution_percentage = 100


def material(name, rgb, metal, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*rgb, 1)
    mat.metallic, mat.roughness = metal, roughness
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = roughness
    return mat


rubber = material("rubber", (.015, .016, .019), .04, .56)
satin = material("satin", (.029, .032, .047), .75, .25)
silver = material("silver", (.75, .78, .83), .86, .18)
copper = material("copper", (.31, .091, .022), .82, .26)
gold = material("gold", (.99, .55, .19), .77, .18)
alloy = material("alloy", (.13, .145, .18), .81, .26)
rotor = material("disc", (.24, .25, .26), .74, .46)
black = material("barrel", (.008, .01, .013), .23, .42)


def axial(x, radius, angle):
    return (x, -radius * cos(angle), radius * sin(angle))


def obj(name, points, faces, mats, slots=None, angle=38):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    assert not mesh.validate(verbose=True), name
    for mat in mats:
        mesh.materials.append(mat)
    if slots is not None:
        mesh.polygons.foreach_set("material_index", slots)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    mesh.set_sharp_from_angle(angle=radians(angle))
    item = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(item)
    return item


def casing():
    # Four 6 mm deep rain channels and 62 diagonal mould cuts. The pitch
    # and phase agree with the finer, shaded sipes in src/lacquer.mjs.
    profile = [
        (-.147, .267), (-.153, .308), (-.149, .337),
        (-.140, .352), (-.123, .364), (-.105, .3695),
    ]
    for x in (-.084, -.034, .016, .066):
        r = .371 - .13 * x*x
        profile += [(x-.0046, r), (x-.003, r-.006),
                    (x+.003, r-.006), (x+.0046, r)]
    profile += [(.080, .3702), (.106, .369), (.127, .364),
                (.141, .355), (.148, .343), (.151, .337),
                (.1532, .335), (.154, .332), (.1522, .331),
                (.155, .316), (.155, .299), (.154, .294),
                (.158, .288), (.158, .282), (.141, .279), (.141, .267)]
    count = 62
    verts, faces, cols = [], [], []
    for i in range(count):
        columns = []
        for x, r in profile:
            pitch = .5 + 11 * min(.148, max(.08, x)) - 1
            shape = [(0, 0)]
            if .08 < x < .148:
                shape = [(-.12, 0), (0, -.0058), (.12, 0)]
            columns.append(list(range(len(verts), len(verts) + len(shape))))
            for shift, depth in shape:
                verts.append(axial(x, r + depth, (i + pitch + shift) * tau / count))
        cols.append(columns)
    for i, row in enumerate(cols):
        after = cols[(i+1) % count]
        for k in range(len(row)-1):
            a, b = row[k:k+2]
            c, d = after[k:k+2]
            if len(a) == len(b):
                for j in range(len(a)-1):
                    faces.append((a[j], b[j], b[j+1], a[j+1]))
            elif len(b) == 3:
                faces.extend([(a[0], b[0], b[1]), (a[0], b[1], b[2])])
            else:
                faces.extend([(a[0], b[0], a[1]), (a[1], b[0], a[2])])
            faces.append((a[-1], b[-1], d[0], c[0]))
    return obj("305-35 R21  /  rain channels", verts, faces, [rubber], angle=54), count


def ramp(x, lo, hi):
    u = min(1, max(0, (x-lo)/(hi-lo)))
    return u*u*(3-2*u)


def blades(style):
    # The central opening tapers to a 3 mm shadow line at the hub.
    # Contrasting metal is a cut face, never an overlapping decal mesh.
    count = [5, 6, 10][style]
    pair = [(satin, silver), (copper, gold), (alloy, silver)][style]
    verts, faces, slots = [], [], []
    for n in range(count):
        for sign in (-1, 1):
            prev = None
            for u in (.032, .19, .32, .45, .56, .68, .84, .93, 1):
                r = .057 + .215*u
                sweep = [.094, .399, .022][style]*u
                # Angular envelope of the high-speed wheel in rims.mjs.
                opening = [.241*ramp(u, .08, .95), .191*ramp(u, .36, 1), .078*u][style]
                half = [.021-.010*u, (.026 if sign > 0 else .016)-.01*u,
                        .012-.0052*u][style]/r
                inside = max(.0015/r, opening-half)
                outside = opening+half
                crown = .13 + .035*sin(.869*pi*u) + (.012 if style != 2 else -.001)*u
                front = [.47, .56, .38][style] + .12 * (u-.5)
                trim = [(.03, -.032), (0, -.009), (.13, -.003), (front, .001),
                        (.9, -.001), (1, -.005), (1, -.029)]
                now = []
                for k, depth in trim:
                    theta = tau*n/count + sweep + sign*(inside+k*(outside-inside))
                    now.append(len(verts))
                    verts.append(axial(crown+depth, r, theta))
                if prev:
                    for j in range(len(now)):
                        k = (j+1) % len(now)
                        face = (prev[j], now[j], now[k], prev[k])
                        faces.append(face if sign < 0 else tuple(reversed(face)))
                        slots.append(int(j == 3))
                prev = now
    item = obj(["01  /  Fork", "02  /  Sweep", "03  /  Turbine"][style],
               verts, faces, pair, slots, angle=32)
    return item, count


def pack(item, repeats):
    # Keep split normals from the full Blender mesh, including the seam,
    # then store a single repeat. All other sectors are exact rotations.
    mesh = item.data
    mesh.calc_loop_triangles()
    corners = mesh.corner_normals
    assert len(mesh.polygons) % repeats == len(mesh.vertices) % repeats == 0
    per = len(mesh.polygons) // repeats
    stride = len(mesh.vertices) // repeats
    cs = cos(tau/repeats)
    sn = sin(tau/repeats)
    blocks = []
    for slot, mat in enumerate(mesh.materials):
        lookup, indices = {}, []
        for tri in mesh.loop_triangles:
            if tri.polygon_index >= per or tri.material_index != slot:
                continue
            assert tri.area > 1e-10
            for loop in tri.loops:
                # Reference the start of the next sector instead of rounding
                # the same shared position twice at different orientations.
                offset, vi = divmod(mesh.loops[loop].vertex_index, stride)
                assert offset in (0, 1)
                p = mesh.vertices[vi].co
                n = corners[loop].vector
                # Blender Z up -> Three.js Y up, preserving winding.
                q = tuple(round(v*80000) for v in (p.x, p.z, -p.y))
                y, z = n.z, -n.y
                if offset:
                    y, z = y*cs-z*sn, z*cs+y*sn
                q += tuple(round(v*32767) for v in (n.x, y, z))
                indices.append((offset, lookup.setdefault(q, len(lookup))))
        data = struct.pack("<H", len(lookup))
        data += b"".join(struct.pack("<6h", *v) for v in lookup)
        data += struct.pack(f"<{len(indices)}H", *[i+k*len(lookup) for k, i in indices])
        blocks.append([mat.name, base64.b64encode(data).decode("ascii")])
    print(item.name, len(mesh.loop_triangles), "triangles")
    return repeats, blocks


tyre, nt = casing()
sets = [blades(i) for i in range(3)]
with (OUT / "wheels.mjs").open("w", encoding="utf8", newline="\n") as file:
    file.write("// Generated by blender/wheels.py. One sector per rotating part.\n")
    file.write("export const casing = " + json.dumps(pack(tyre, nt)) + "\n")
    file.write("export const designs = " + json.dumps([pack(*s) for s in sets]) + "\n")


def guide(label, mat, profile):
    vs, faces = [], []
    for x, r in profile:
        for i in range(64):
            vs.append(axial(x, r, tau*i/64))
    for i in range(0, len(vs)-64, 64):
        for n in range(64):
            a, b = i+n, i+(n+1)%64
            faces.append((a, a+64, b+64, b))
    return obj("Fit  /  " + label, vs, faces, [mat])


barrel = guide("Barrel", black, [(.14, .275), (.118, .255), (-.133, .255), (-.147, .277)])
bead = guide("Lip", silver, [(.143, .278), (.163, .274), (.165, .267), (.16, .262)])
inner = guide("Rim", alloy, [(.146, .28), (.161, .266), (.158, .256), (.12, .255)])
disc = guide("Rotor", rotor, [(-.014, .218), (.003, .222), (.016, .222), (.023, .217), (.023, .09)])
boss = guide("Mount", satin, [(.021, .12), (.037, .112), (.037, .083), (.114, .079),
                              (.14, .07), (.153, .031), (.152, .001)])
lock = guide("Centre", silver, [(.144, .035), (.168, .029), (.17, .022), (.17, .001)])
for idx, (wheel, _) in enumerate(sets):
    parent = bpy.data.objects.new("Wheel " + str(idx+1), None)
    scene.collection.objects.link(parent)
    parent.empty_display_size = .04
    parent.location = (0, .82*(idx-1), .371)
    parent.rotation_euler.z = radians(-23)
    wheel.parent = parent
    for piece in (tyre, barrel, bead, inner, disc, boss, lock):
        if idx == 0:
            copy = piece
        else:
            copy = piece.copy()
            scene.collection.objects.link(copy)
        copy.parent = parent


def aim(item, location):
    item.location = location
    item.rotation_euler = (Vector((0, 0, .371)) - item.location).to_track_quat("-Z", "Y").to_euler()


for i, (loc, watts) in enumerate([((.9, -1.5, 2.5), 135), ((-.9, 1, 1.5), 85),
                                   ((1.7, 2, .3), 90)]):
    light = bpy.data.lights.new("Softbox", "AREA")
    light.energy = watts
    light.shape = "RECTANGLE"
    light.size = 1.8
    light.size_y = .6
    lamp = bpy.data.objects.new("Softbox", light)
    scene.collection.objects.link(lamp)
    aim(lamp, loc)
    lamp.hide_set(True)
cam = bpy.data.cameras.new("Lineup")
cam.type = "ORTHO"
cam.ortho_scale = 2.62
scene.camera = bpy.data.objects.new("Lineup", cam)
scene.collection.objects.link(scene.camera)
aim(scene.camera, (4.8, 0, 1.34))
scene.camera.hide_set(True)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_perspective = "CAMERA"
            space.shading.color_type = "MATERIAL"
            space.overlay.show_overlays = False
            space.clip_start = .001
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "blender" / "Wheels.blend"), compress=True)
