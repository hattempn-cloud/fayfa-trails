"""Run blender -b --factory-startup --python blender/flora.py.

Three road and terrace plants. Blender units are metres. Each object has
its own origin on the soil line, with 4 cm of stem below ground.
"""
import bpy
import json
from pathlib import Path
from random import Random
from math import tau, sin, cos, pi
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
rng = Random(90253)
rand = rng.uniform
up = V((0, 0, 1))
step = pi * (3 - 5**.5)


def radial(a):
    return V((cos(a), sin(a), 0))


def rgb(hexcode):
    def linear(v):
        return v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
    return V(linear(int(hexcode[k:k+2], 16)/255) for k in (0, 2, 4))


# The saved Blender material reads the same linear per-vertex colours as
# the game. A single material covers stems, fruit, flowers and leaves.
mat = bpy.data.materials.new("Terrace  /  vertex colour")
mat.use_nodes = True
shader = mat.node_tree.nodes.get("Principled BSDF")
shader.inputs["Roughness"].default_value = .77
tint = mat.node_tree.nodes.new("ShaderNodeVertexColor")
tint.layer_name = "Tint"
tint.location = (-480, 300)
mat.node_tree.links.new(tint.outputs["Color"], shader.inputs["Base Color"])


class Plant:
    def __init__(self):
        self.points, self.colours, self.faces = [], [], []

    def point(self, p, col):
        self.points.append(tuple(p))
        self.colours.append(tuple(min(1, max(0, v)) for v in col)+(1,))
        return len(self.points)-1

    def strip(self, a, b):
        for i in range(len(a)-1):
            self.faces.append((a[i], b[i], b[i+1], a[i+1]))

    def stem(self, path, radii, shades, sides=3):
        axis = (path[-1]-path[0]).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u).normalized()
        prev = []
        for origin, radius, shade in zip(path, radii, shades):
            ring = []
            for i in range(sides):
                a = tau*i/sides
                ring.append(self.point(origin+radius*(u*cos(a)+v*sin(a)), shade))
            if prev:
                self.strip(ring+[ring[0]], prev+[prev[0]])
            prev = ring

    def bud(self, base, tip, w, col, end, sides=4):
        # Tapered seed, coffee cherry or pendant tubular flower.
        axis = (tip-base).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        a, b = self.point(base, col*.6), self.point(tip, end)
        ring = []
        for k in range(sides):
            angle = tau*k/sides
            ring.append(self.point(base.lerp(tip, .54) + w*(u*cos(angle)+v*sin(angle)), col))
        for i in range(sides):
            self.faces.extend([(ring[i-1], ring[i], b), (ring[i], ring[i-1], a)])

    def finish(self, name, x, budget):
        m = bpy.data.meshes.new(name)
        m.from_pydata(self.points, [], self.faces)
        m.update()
        assert not m.validate(verbose=True)
        m.polygons.foreach_set("use_smooth", [True]*len(self.faces))
        attr = m.color_attributes.new(name="Tint", type="FLOAT_COLOR", domain="POINT")
        attr.data.foreach_set("color", [n for values in self.colours for n in values])
        m.materials.append(mat)
        ob = bpy.data.objects.new(name, m)
        scene.collection.objects.link(ob)
        ob.location.x = x
        m.calc_loop_triangles()
        assert len(m.loop_triangles) < budget
        assert all(t.area > 1e-8 for t in m.loop_triangles)
        def xyz(p):
            return (round(p.x, 5), round(p.z, 5), round(-p.y, 5))
        out = dict(name=name,
                   positions=[v for pt in m.vertices for v in xyz(pt.co)],
                   colors=[round(v, 5) for c in attr.data for v in c.color[:3]],
                   indices=[v for tri in m.loop_triangles for v in tri.vertices],
                   normals=[v for pt in m.vertices for v in xyz(pt.normal)])
        print(name, len(m.loop_triangles), "triangles, height", max(out["positions"][1::3]))
        return out


def tussock():
    p = Plant()
    root = rgb("35331a")
    for i in range(39):
        a = step*i + rand(-.15, .15)
        d = radial(a)
        t = radial(a+pi*.5)
        bend = rand(.55, 1) if i < 15 else rand(.1, .8)
        foot = d*rand(.025, .1)+t*rand(-.09, .09)
        length = rand(.28, .46)
        width = rand(.016, .032)
        tip = foot + d*(bend*length*.68) + t*rand(-.045, .062) + up*length*(1-.57*bend)
        shade = rgb(rng.choice(["83843c", "889741", "7e842f", "67752d", "727e31"]))
        gold = rgb(rng.choice(["d3c165", "cbbb66", "adb553", "9ea446"]))
        w = radial(a + rand(.35, 2.8))
        row = [p.point(foot+w*s*width-.04*up, root) for s in (-1, 1)]
        if i < 15:
            hinge = foot+d*bend*length*.18 + up*length*(.52-.075*bend)
            mid = [p.point(hinge+t*s*width*.66, shade) for s in (-1, 1)]
            p.strip(row, mid)
            row = mid
        peak = p.point(tip, shade.lerp(gold, rand(.35, .95)))
        p.faces.append((row[0], peak, row[1]))
    for i in range(5):
        a = i*step+.43
        d, t = radial(a), radial(a+.5*pi)
        start = d*rand(.01, .07) - .04*up
        neck = start + up*rand(.34, .465) + d*rand(.025, .15)
        end = neck + up*rand(.067, .1) + d*.038
        p.strip([p.point(start+t*s*.004, root) for s in (-1, 1)],
                [p.point(neck+t*s*.002, rgb("b29b47")) for s in (-1, 1)])
        for edge in (d, t):
            base = p.point(neck, rgb("a98133"))
            tip = p.point(end, rgb("f5da8b"))
            mid = [p.point(neck.lerp(end,.42)+edge*s*.012, rgb("ddbb61")) for s in (-1,1)]
            p.faces.extend([(base, tip, mid[0]), (base, mid[1], tip)])
    return p.finish("Rosemary grass", -1.02, 100)


def aloe():
    p = Plant()
    for i in range(20):
        # Outer blades arc down to the earth. The newest growth stands upright.
        a = step*i+rand(-.16, .16)
        d, t = radial(a), radial(a+.5*pi)
        age = i/19
        reach = (.39 - .314*age)*rand(.78, 1.11)
        height = (.095 + .338*age)*rand(.8, 1.09)
        width = rand(.046, .067)*(1-.42*age)
        sway = rand(-.06, .06)
        tint = rgb(rng.choice(["488976", "558e76", "609775", "4c7968", "658d73"]))
        row = []
        for u, w in ((0, .56), (.32, 1), (.68, .56)):
            center = d*(.012+reach*u**1.43) + t*(sway*u*u)
            center += up*(-.04 + (height+.04)*u + sin(pi*u)*(.094-.074*age))
            col = rgb("183e32").lerp(tint, min(1, 1.45*u))
            ridge = ((1-age)*up - d*age)*w*width*.24
            line = [p.point(center-t*w*width, col*1.32),
                    p.point(center+ridge, col*.86),
                    p.point(center+t*w*width, col*1.17)]
            if row:
                p.strip(row, line)
            row = line
        point = p.point(d*(.012+reach)+t*sway+up*height, rgb("babe6f") if age < .25 else rgb("8ebe87"))
        p.faces.extend([(row[0], point, row[1]), (row[1], point, row[2])])
    stalk = [V((.0, 0, -.04)), V((.022, -.015, .35)), V((.104, -.01, .53)), V((.12, .0, .679))]
    p.stem(stalk, [.014, .01, .008, .005],
           [rgb(v) for v in ("254c26", "698944", "b48e31", "dd6530")], 4)
    for i in range(27):
        u, a = i/26, step*i
        center = stalk[-2].lerp(stalk[-1], u)
        tip = center + radial(a)*(.048-.034*u) + up*(-.036+.071*u)
        colour = rgb("bd3613").lerp(rgb("fa7624"), u)
        p.bud(center, tip, .012, colour, rgb("ffb12c"), 3)
    return p.finish("Aloe", -.19, 400)


def coffee():
    p = Plant()
    trunk = [V((0, 0, -.04)), V((.018, -.012, .21)), V((-.037, .019, .47)),
             V((-.022, .035, .75)), V((.011, .012, 1.01)), V((.049, .03, 1.23))]
    p.stem(trunk, [.048, .04, .031, .025, .016, .009],
           [rgb(c) for c in ("301f13", "523621", "624931", "6b4a2a", "7b5c33", "839045")], 4)

    def leaf(node, a, length, lift, brightness):
        direction = radial(a)
        width = length*rand(.21, .295)
        edge = radial(a+.5*pi)*width + up*rand(-.039, .039)
        peak = node + direction*length + up*lift
        col = rgb(rng.choice(["357034","356827","48792d","3b7833","558537","2e6730"]))*brightness
        dark = col*.42
        fresh = col.lerp(rgb("9dae4a"), rand(.04,.22)*brightness)
        start, end = p.point(node, dark), p.point(peak, fresh)
        prev = [start]
        for u, scale, h, c in ((.31, .93, .034, col*.7), (.64, 1, .042, col*1.11)):
            middle = node.lerp(peak, u) + up*h
            now = [p.point(middle-edge*scale, c*.84), p.point(middle+edge*scale, c*1.16)]
            if len(prev) == 1:
                p.faces.append((start, now[0], now[1]))
            else:
                p.strip(prev, now)
            prev = now
        p.faces.append((prev[0], end, prev[1]))

    for i in range(13):
        a = step*i + rand(-.12, .12)
        d, t = radial(a), radial(a+.5*pi)
        u = i/12
        z = .21 + u*.89
        for left, right in zip(trunk, trunk[1:]):
            if left.z <= z <= right.z:
                root = left.lerp(right, (z-left.z)/(right.z-left.z))
                break
        span = .225 + .2*sin(pi*(u*.94+.08)) + rand(-.04, .045)
        mid = root + d*span*.47 + up*rand(.095,.14) + t*rand(-.062,.062)
        tip = root + d*span + up*rand(.12,.17)
        p.stem([root, mid, tip], [.017, .011, .0055],
               [rgb("56361c"), rgb("765530"), rgb("858543")])
        for j in range(5):
            q = .15 + j*.21
            node = root.lerp(mid, q*2) if q < .5 else mid.lerp(tip, q*2-1)
            for s in (-1, 1):
                size = rand(.18, .258) * (1-.20*u**3)
                leaf(node, a + s*(1.51-.94*q+rand(-.21,.21)), size,
                     rand(-.105, .038)+.053*u, (.59+.41*u)*(.85+.34*q))
        if i % 2 == 1:
            near = mid.lerp(tip, .34)
            for j in range(3):
                apex = near + t*(j-1)*.026 + d*(j%2)*.018
                end = apex - up*rand(.045,.06) + t*(j-1)*.013
                p.bud(apex, end, .024, rgb(["b42312", "ce3615", "9e1e0d"][j]), rgb("7b130b"))
    for i in range(8):
        leaf(trunk[-1], step*i, rand(.13, .219), rand(.014,.125), rand(1.16,1.55))
    return p.finish("Coffee", .98, 900)


out = [tussock(), aloe(), coffee()]
path = ROOT / "assets" / "blender" / "flora.mjs"
path.parent.mkdir(exist_ok=True, parents=True)
text = "// Generated by blender/flora.py. Metres, Y up, linear RGB.\nexport const flora = [\n"
text += ",\n".join(json.dumps(o, separators=(",", ":")) for o in out) + "\n]\n"
assert len(text) < 220000
path.write_text(text, encoding="utf8", newline="\n")
scene.world = bpy.data.worlds.new("Terrace sky")
scene.world.color = (.51, .59, .75)
scene.render.engine = "CYCLES"
scene.cycles.samples = 8
scene.cycles.use_denoising = True
scene.render.resolution_x = 1536
scene.render.resolution_y = 850
scene.render.resolution_percentage = 100
target = V((.1, 0, .66))
camera = bpy.data.cameras.new("Botanical study")
camera.type = "ORTHO"
camera.ortho_scale = 3.3
scene.camera = bpy.data.objects.new("Botanical study", camera)
scene.collection.objects.link(scene.camera)
scene.camera.location = (.1, -4, 2.28)
scene.camera.rotation_euler = (target-scene.camera.location).to_track_quat("-Z", "Y").to_euler()
for loc, watts in [((-1, -1.4, 2.8), 145), ((2, .75, 1.7), 65)]:
    data = bpy.data.lights.new("Garden daylight", "AREA")
    data.energy = watts
    data.size = 1.8
    lamp = bpy.data.objects.new("Garden daylight", data)
    scene.collection.objects.link(lamp)
    lamp.location = loc
    lamp.rotation_euler = (target-lamp.location).to_track_quat("-Z", "Y").to_euler()
    lamp.hide_set(True)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_perspective = "CAMERA"
            space.shading.color_type = "VERTEX"
            space.overlay.show_overlays = False
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "blender" / "TerracePlants.blend"), compress=True)
