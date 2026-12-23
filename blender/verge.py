"""Run blender -b --factory-startup --python blender/verge.py.

Small things beside the road: two grass clumps, three weathered stones and a
denser coffee shrub. Metres, origin on the soil line, linear vertex colours.
"""
import bpy
import bmesh
import json
import base64
import numpy as np
from math import cos, sin, tau, pi
from pathlib import Path
from random import Random
from mathutils import Vector as V, noise

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = Random(71923)
rand = rng.uniform
up = V((0, 0, 1))
golden = pi * (3 - 5 ** .5)
flat = lambda a: V((cos(a), sin(a), 0))


def rgb(h):
    f = lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return V(f(int(h[k:k + 2], 16) / 255) for k in (0, 2, 4))


class Shape:
    def __init__(self):
        self.p, self.c, self.n, self.f = [], [], [], []

    def at(self, p, c, n=None):
        self.p.append(tuple(p))
        self.c.append(tuple(min(1, max(0, x)) for x in c))
        self.n.append(None if n is None else tuple(n.normalized()))
        return len(self.p) - 1


def pack(values, kind, scale=1):
    a = np.round(np.array(values, float).ravel() * scale)
    info = np.iinfo(np.dtype(kind))
    assert a.min() >= info.min and a.max() <= info.max
    return base64.b64encode(a.astype(kind).tobytes()).decode()


exported = []


def finish(name, s, budget, x):
    m = bpy.data.meshes.new(name)
    m.from_pydata(s.p, [], s.f)
    m.validate()
    m.update()
    m.calc_loop_triangles()
    tri = [v for t in m.loop_triangles for v in t.vertices]
    assert len(tri) / 3 <= budget, (name, len(tri) / 3)
    normals = [n or tuple(v.normal) for n, v in zip(s.n, m.vertices)]
    a = m.color_attributes.new("Tint", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", [v for c in s.c for v in (*c, 1)])
    o = bpy.data.objects.new(name, m)
    o.location.x = x
    scene.collection.objects.link(o)
    turn = lambda v: (v[0], v[2], -v[1])
    exported.append(dict(name=name, unit=1 / 16000,
                         positions=pack([turn(p) for p in s.p], "<i2", 16000),
                         normals=pack([turn(n) for n in normals], "<i1", 127),
                         colors=pack([[v ** .5 for v in c] for c in s.c], "<u1", 255),
                         indices=pack(tri, "<u2")))
    print(name, len(s.p), "vertices", len(tri) // 3, "triangles", flush=True)


def grass(name, count, tall, spread, greens, tips, x):
    s = Shape()
    root = rgb("2b2c14")
    for i in range(count):
        a = golden * i + rand(-.3, .3)
        r = spread * (i / count) ** .5
        foot = flat(a) * r
        lean = flat(a + rand(-.9, .9))
        side = flat(a + rand(0, tau))
        side = (side - lean * side.dot(lean) * .7).normalized()
        h = tall * rand(.55, 1) * (1 - .35 * r / spread)
        w = rand(.0045, .0085)
        bend = rand(.15, .75) * h
        green, tip = rgb(rng.choice(greens)) * rand(.8, 1.15), rgb(rng.choice(tips))
        # Blades are lit like the ground beneath them, not as thin cards.
        n = up + lean * .35
        row = None
        for u, k in ((-.12, 1), (.45, .82)):
            c = foot + lean * bend * max(0, u) ** 1.8 + up * h * u
            shade = root.lerp(green, min(1, max(0, u) * 2.1))
            now = [s.at(c - side * w * k, shade, n), s.at(c + side * w * k, shade, n)]
            if row:
                s.f.append((row[0], row[1], now[1], now[0]))
            row = now
        end = s.at(foot + lean * bend + up * h * (1 - .28 * bend / h), green.lerp(tip, rand(.25, .8)), n)
        s.f.append((row[0], row[1], end))
    finish(name, s, 160, x)


grass("Turf clump", 44, .2, .19, ["4f6a26", "5b7429", "48611f", "67782f"], ["8d9a48", "a0a257", "76893a"], -1.6)
grass("Dry clump", 34, .33, .15, ["6f7434", "7b7836", "5f6a2c"], ["c0ae6c", "b3a15f", "cdbd80"], -1.1)


def stone(name, seed, squash, x):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=.5)
    r = Random(seed)
    # Split faces first, then weathering, as basalt breaks along joints.
    planes = []
    for _ in range(9):
        n = V((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized()
        planes.append((n, r.uniform(.29, .43)))
    for v in bm.verts:
        for n, d in planes:
            t = v.co.dot(n) - d
            if t > 0:
                v.co -= n * t * .93
        q = v.co * 3.1 + V((seed, 0, 0))
        v.co *= 1 + .1 * noise.noise(q) + .045 * noise.noise(q * 3.3)
        v.co.x *= squash[0]
        v.co.y *= squash[1]
        v.co.z *= squash[2]
    m = bpy.data.meshes.new("raw")
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new("raw", m)
    scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    d = o.modifiers.new("d", "DECIMATE")
    d.ratio = 190 / len(m.polygons)
    bpy.ops.object.modifier_apply(modifier="d")
    s = Shape()
    base, warm, lichen = rgb("5a5650"), rgb("7a6a55"), rgb("8d8f76")
    for f in m.polygons:
        ids = []
        for i in f.vertices:
            v = m.vertices[i]
            # Mostly faceted, so broken edges stay crisp at a few metres.
            nor = f.normal * .72 + v.normal * .28
            k = noise.noise(v.co * 4 + V((0, seed, 0))) * .5 + .5
            c = base.lerp(warm, k)
            if nor.z > .45:
                c = c.lerp(lichen, .5 * max(0, noise.noise(v.co * 9) + .25))
            low = min(1, max(.3, .55 + v.co.z * 1.7))
            ids.append(s.at(v.co, c * low * rand(.93, 1.07), nor))
        s.f.append(tuple(ids))
    bpy.data.objects.remove(o)
    finish(name, s, 200, x)


stone("Stone A", 3, (1, .78, .62), -.3)
stone("Stone B", 11, (.86, 1, .74), .5)
stone("Stone C", 27, (1.15, .7, .5), 1.4)


def coffee(x):
    """Arabica: opposite pairs of dark, wavy leaves on level side branches."""
    s = Shape()

    def stem(path, radii, colours, sides=4):
        prev = None
        for i, (c, r, col) in enumerate(zip(path, radii, colours)):
            axis = (path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]).normalized()
            u = axis.orthogonal().normalized()
            v = axis.cross(u)
            ring = [s.at(c + r * (u * cos(tau * k / sides) + v * sin(tau * k / sides)), col, u * cos(tau * k / sides) + v * sin(tau * k / sides)) for k in range(sides)]
            if prev:
                s.f.extend((prev[k], prev[(k + 1) % sides], ring[(k + 1) % sides], ring[k]) for k in range(sides))
            prev = ring

    greens = [rgb(c) for c in ("1f4420", "264d22", "2b5426", "1b3d1f", "315a29")]

    def leaf(node, a, size, lift, fresh):
        d, t = flat(a), flat(a + pi / 2)
        w = size * rand(.19, .235)
        roll = rand(-.3, .3)
        col = rng.choice(greens).lerp(rgb("5f8a34"), fresh)
        rows = []
        for u, k, h in ((.36, .98, .055), (.72, .74, .04)):
            c = node + d * size * u + up * (lift * u + h * size * 2.2 * (1 - u * .4))
            edge = t * w * k + up * roll * w
            nor = up + d * .25
            rows.append([s.at(c - edge - up * w * .3, col * .92, nor - t * .55), s.at(c + edge - up * w * .3, col * 1.1, nor + t * .55)])
        start = s.at(node, col * .5, up)
        end = s.at(node + d * size + up * (lift - size * .14), col * 1.25, up + d * .8)
        s.f.append((start, rows[0][0], rows[0][1]))
        s.f.append((rows[0][0], rows[1][0], rows[1][1], rows[0][1]))
        s.f.append((rows[1][0], end, rows[1][1]))

    trunk = [V((0, 0, -.05)), V((.015, -.01, .3)), V((-.02, .015, .68)), V((.005, .01, 1.02)), V((.02, .0, 1.24))]
    wood = [rgb(c) for c in ("3a2c20", "54422f", "62503a", "5d6334", "56702f")]
    stem(trunk, [.03, .024, .018, .011, .006], wood, 5)
    for i in range(15):
        a = golden * i + rand(-.12, .12)
        u = i / 14
        z = .16 + u * .95
        for l, r in zip(trunk, trunk[1:]):
            if l.z <= z <= r.z:
                root = l.lerp(r, (z - l.z) / (r.z - l.z))
        d, t = flat(a), flat(a + pi / 2)
        span = (.27 + .2 * sin(pi * min(1, u * .9 + .1))) * (1 - .4 * u ** 3) * rand(.88, 1.1)
        mid = root + d * span * .5 + up * rand(.03, .08) + t * rand(-.03, .03)
        tip = root + d * span + up * rand(-.03, .06)
        stem([root, mid, tip], [.0085, .006, .003], [wood[2], wood[3], wood[4]], 3)
        for j in range(6):
            q = .2 + j * .16
            node = root.lerp(mid, q * 2) if q < .5 else mid.lerp(tip, min(1, q * 2 - 1))
            for e in (-1, 1):
                leaf(node, a + e * (1.32 - .75 * q + rand(-.16, .16)), rand(.125, .18) * (1 - .22 * u), rand(-.055, .01), (.05 + .3 * q * u) * rand(.4, 1.2))
        if i in (2, 3, 5, 6, 8, 9, 11):
            # Tight clusters sit on the wood, mostly ripe with a few green.
            for j in range(4):
                c = root.lerp(mid, .5 + .16 * j) + t * (.011 if j % 2 else -.011) - up * .008
                r = .0088
                col = rgb(rng.choice(["8e1a14", "a32117", "7a1511", "9c3a18", "5d7a2c"]))
                top, bottom = s.at(c + up * r, col * 1.25, up), s.at(c - up * r, col * .5, -up)
                ring = [s.at(c + r * flat(tau * k / 4), col, flat(tau * k / 4)) for k in range(4)]
                for k in range(4):
                    s.f.append((ring[k], ring[(k + 1) % 4], top))
                    s.f.append((ring[(k + 1) % 4], ring[k], bottom))
    for i in range(7):
        leaf(trunk[-1], golden * i, rand(.09, .14), rand(.02, .07), rand(.5, .9))
    finish("Coffee", s, 1300, 2.6)


coffee(2.6)
text = "// Generated by blender/verge.py. Metres, Y up. Colours are stored as square roots.\nexport const verge = [\n"
text += ",\n".join(json.dumps(o, separators=(",", ":")) for o in exported) + "\n]\n"
(ROOT / "assets" / "blender" / "verge.mjs").write_text(text, encoding="utf8", newline="\n")
print("wrote", len(text), "bytes", flush=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "blender" / "Verge.blend"), compress=True)
