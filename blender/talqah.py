"""Run blender -b --factory-startup --python blender/talqah.py.

The old fig of Al Nafiah market. Fused stems rise from rock beside the lower
passage, pass through the opening in the cafe roof and spread above it. The
origin is the foot of the tree. Blender x, y, z are game x, -z, y in metres.
Outputs a reduced mesh with baked colour and object space normals.
"""
import bpy
import json
import base64
import time
import numpy as np
from math import cos, sin, tau, pi
from pathlib import Path
from random import Random
from mathutils import Vector as V, noise
from mathutils.kdtree import KDTree

ROOT = Path(__file__).resolve().parents[1]
T0 = time.time()
DECK = 3.85            # cafe roof above the passage
HOLE = V((.37, .07, 0))  # centre of the opening, radius 1.34 at its narrowest
SIZE = 2048
rng = Random(60417)
rand = rng.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def say(*a):
    print("[talqah %5.1fs]" % (time.time() - T0), *a, flush=True)


points, faces, bones = [], [], []


def curve(knots, n):
    """Catmull-Rom through (x, y, z, radius) knots."""
    k = [np.array(p, float) for p in knots]
    k = [2 * k[0] - k[1]] + k + [2 * k[-1] - k[-2]]
    out = []
    spans = len(k) - 3
    for i in range(n + 1):
        t = min(spans - 1e-6, spans * i / n)
        j, u = int(t), t - int(t)
        a, b, c, d = k[j:j + 4]
        out.append((b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))).tolist())
    return out


def tube(path, sides=14, into=None, bone=True):
    """Closed tapered tube. Bones let the bark follow each stem."""
    P, F = into or (points, faces)
    base, prev = len(P), None
    u = None
    run = rand(0, 40)
    for i, p in enumerate(path):
        c, r = V(p[:3]), max(.008, p[3])
        a, b = V(path[max(0, i - 1)][:3]), V(path[min(len(path) - 1, i + 1)][:3])
        axis = (b - a).normalized()
        u = axis.orthogonal().normalized() if u is None else (u - axis * u.dot(axis)).normalized()
        v = axis.cross(u)
        if i:
            run += (c - V(path[i - 1][:3])).length
        if bone:
            bones.append((c, axis, run))
        ring = []
        for s in range(sides):
            g = tau * s / sides
            ring.append(len(P))
            P.append(tuple(c + r * (cos(g) * u + sin(g) * v)))
        if prev:
            F.extend((prev[s], prev[(s + 1) % sides], ring[(s + 1) % sides], ring[s]) for s in range(sides))
        prev = ring
    F.append(tuple(reversed(range(base, base + sides))))
    F.append(tuple(prev))


# Stems. The core closes the gaps between them inside the opening.
tube(curve([(0, 0, -.35, .82), (.1, .02, 1.6, .72), (HOLE.x, HOLE.y, 3.7, .74), (.4, .05, 5.2, .62), (.38, .02, 6.5, .42)], 22), 18)
ends, twigs = [], []
stems = []
for i in range(9):
    a = tau * i / 9 + rand(-.13, .13)
    turn = rand(.16, .5)
    r = rand(.36, .47)
    top = rand(6.35, 7.15)
    lean = rand(.5, .95)
    ring = lambda b, d, z, k, h=HOLE: (h.x * min(1, z / 3.4) + cos(b) * d, h.y * min(1, z / 3.4) + sin(b) * d * (.86 if z < 2 else 1), z, r * k)
    knots = [ring(a, 1.0, -.4, 1.28), ring(a + .05, .9, .35, 1.08), ring(a + turn * .4, .73, 1.7, .93),
             ring(a + turn * .7, .79, 3.62, .98), ring(a + turn, .66, 5.0, .95),
             ring(a + turn * 1.15, .74, 5.95, .86), ring(a + turn * 1.2, lean + .42, top, .72)]
    path = curve(knots, 30)
    # Never swell past the hole in the deck.
    for p in path:
        if 3.2 < p[2] < 4.2:
            d = np.hypot(p[0] - HOLE.x, p[1] - HOLE.y)
            p[3] = float(min(p[3], 1.235 - d))
    tube(path)
    stems.append((a + turn * 1.2, path[-1]))

# Buttress roots grip the rock. The cafe counter stands at y = 1.2.
for i in range(15):
    a = tau * i / 15 + rand(-.15, .15)
    reach = rand(1.5, 2.15)
    if sin(a) > .25:
        reach = min(reach, 1.1 / max(.55, sin(a)))
    bend = rand(-.35, .35)
    r = rand(.13, .23)
    tube(curve([(cos(a) * .82, sin(a) * .74, rand(.95, 1.5), r * .75), (cos(a) * 1.05, sin(a) * .92, .42, r * 1.1),
                (cos(a + bend * .4) * (reach * .72), sin(a + bend * .4) * reach * .68, .1, r * .85),
                (cos(a + bend) * reach, sin(a + bend) * reach * .93, -.12, r * .4)], 14), 10)
# Thin strands that rooted long ago and fused to the trunk.
for i in range(13):
    a = rand(0, tau)
    z0, z1 = rand(-.2, 2.2), rand(4.5, 6.1)
    r = rand(.045, .085)
    k = []
    for q in range(6):
        z = z0 + (z1 - z0) * q / 5
        f = min(1, max(0, z / 3.4))
        d = 1.15 - .05 * f if z < 4.4 else 1.02
        k.append((HOLE.x * f + cos(a + .1 * q) * d, HOLE.y * f + sin(a + .1 * q) * d * (.88 if z < 2 else 1), z, r))
    tube(curve(k, 16), 8)


def reach_for(a):
    # The rose coloured house and its balconies stand north west of the tree.
    return 4.5 if sin(a) > .3 and cos(a) < .45 else 7.6


def limb(start, a, length, rise, r0, r1, depth, sway=.35):
    # Old figs change heading at every scar, so limbs run in shallow elbows.
    knots = []
    n = 7 if depth == 0 else 5
    x, y, z = start[0], start[1], start[2]
    phase, waves = rand(0, tau), rand(.9, 1.7)
    for q in range(n + 1):
        t = q / n
        up = rise * (1 - (1 - t) ** 1.8) - .35 * t ** 3
        up += (.26 if depth == 0 else .15) * (sin(waves * tau * t + phase) - sin(phase)) * min(1, 2.5 * t)
        knots.append((x, y, z + up, r0 + (r1 - r0) * t ** .75))
        h = a + rand(-1, 1) * (.46 if depth == 0 else .62) * (1 if q else .3) + sway * .5 * sin(waves * tau * t)
        x += cos(h) * length / n
        y += sin(h) * length / n
    path = curve(knots, 6 * n)
    tube(path, 12 if depth == 0 else 9)
    return path


for a, tip in stems:
    for b in range(2):
        g = a + (b - .5) * rand(.7, 1.05)
        length = min(reach_for(g), rand(4.7, 7.6))
        path = limb((tip[0], tip[1], tip[2] - .12), g, length, rand(1.35, 3.5), tip[3] * rand(.82, .98), .085, 0)
        ends.append((path[-1], 1))
        for s in range(3):
            at = path[int(len(path) * (.34 + .2 * s + rand(-.05, .05)))]
            h = g + (1 if (s + b) % 2 else -1) * rand(.55, .98)
            far = min(rand(1.9, 3.3), reach_for(h) * .8)
            sub = limb(at, h, far, rand(.5, 1.7), at[3] * .62, .05, 1, .2)
            ends.append((sub[-1], .86))
            if s == 1:
                ends.append((at, .7))
            for w in (-1, 1):
                twigs.append((sub[int(len(sub) * .7)], h + w * rand(.5, .9), rand(.8, 1.5), rand(.3, 1.1)))
                twigs.append((sub[int(len(sub) * .45)], h + w * rand(.7, 1.3), rand(.5, 1.1), rand(.4, 1.2)))
# Low limbs reach out over the paved terrace on the valley side, a little
# above head height, as in the visitor clips.
for g, length, rise in ((-1.18, 7.3, .55), (-1.72, 7.6, .35), (-2.25, 6.7, .8), (-.55, 6.0, .9), (2.95, 5.4, .7)):
    tip = min(stems, key=lambda s: abs((s[0] - g + pi) % tau - pi))[1]
    path = limb((tip[0], tip[1], 6.15), g, length, rise, .2, .07, 0)
    ends.append((path[-1], .8))
    for s in range(4):
        at = path[int(len(path) * (.32 + .17 * s))]
        h = g + (1 if s % 2 else -1) * rand(.6, 1.1)
        sub = limb(at, h, rand(1.5, 2.7), rand(.7, 1.7), at[3] * .6, .045, 1, .2)
        ends.append((sub[-1], .6))
        for w in (-1, 0, 1):
            twigs.append((sub[int(len(sub) * (.55 + .15 * w))], h + w * rand(.5, 1.1), rand(.6, 1.2), rand(.5, 1.3)))
say("skeleton", len(points), "points", len(ends), "leaf anchors")

mesh = bpy.data.meshes.new("Talqah volume")
mesh.from_pydata(points, [], faces)
high = bpy.data.objects.new("Talqah sculpt", mesh)
scene.collection.objects.link(high)
bpy.context.view_layer.objects.active = high
high.select_set(True)
mod = high.modifiers.new("Fuse", "REMESH")
mod.mode = "VOXEL"
mod.voxel_size = .042
mod.adaptivity = 0
soft = high.modifiers.new("Settle", "SMOOTH")
soft.factor = .5
soft.iterations = 7
for m in list(high.modifiers):
    bpy.ops.object.modifier_apply(modifier=m.name)
mesh = high.data
n = len(mesh.vertices)
say("fused", n, "vertices")

tree = KDTree(len(bones))
for i, (c, _, _) in enumerate(bones):
    tree.insert(c, i)
tree.balance()
co = np.empty(n * 3)
mesh.vertices.foreach_get("co", co)
co = co.reshape(-1, 3)
no = np.empty(n * 3)
mesh.vertices.foreach_get("normal", no)
no = no.reshape(-1, 3)
radial, along = np.empty((n, 3)), np.empty(n)
for i in range(n):
    p = V(co[i])
    _, j, _ = tree.find(p)
    c, axis, run = bones[j]
    d = p - c
    t = d.dot(axis)
    radial[i] = d - axis * t
    along[i] = run + t
# Muscular flutes and old scars, kept shallow near the opening.
push = np.empty(n)
for i in range(n):
    q = radial[i]
    flute = noise.noise(V((q[0] * 5.2, q[1] * 5.2, q[2] * 5.2 + along[i] * .55)))
    lump = noise.noise(V(co[i]) * 1.3 + V((7, 3, 1)))
    push[i] = .036 * flute + .045 * lump
    if 3.2 < co[i][2] < 4.2:
        push[i] = min(push[i], .012)
co += no * push[:, None]
mesh.vertices.foreach_set("co", co.ravel())
a = mesh.attributes.new("radial", "FLOAT_VECTOR", "POINT")
a.data.foreach_set("vector", radial.ravel())
a = mesh.attributes.new("along", "FLOAT", "POINT")
a.data.foreach_set("value", along)
mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
mesh.update()
say("sculpted")

low = high.copy()
low.data = high.data.copy()
low.name = "Talqah"
scene.collection.objects.link(low)
high.select_set(False)
low.select_set(True)
bpy.context.view_layer.objects.active = low
tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
dec = low.modifiers.new("Reduce", "DECIMATE")
dec.ratio = 20500 / tris
bpy.ops.object.modifier_apply(modifier=dec.name)
for name in ("radial", "along"):
    low.data.attributes.remove(low.data.attributes[name])
say("reduced from", tris, "to", len(low.data.polygons))

# The trunk is seen from arm's length, so it gets most of the texture.
low.data.uv_layers.new(name="UV")
trunk = np.array([p.center.z < 6.3 and np.hypot(p.center.x - .3, p.center.y) < 2.4 for p in low.data.polygons])
bpy.ops.object.mode_set(mode="EDIT")
for part in (trunk, ~trunk):
    bpy.ops.object.mode_set(mode="OBJECT")
    low.data.polygons.foreach_set("select", part)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0)
bpy.ops.object.mode_set(mode="OBJECT")
uv = np.empty(len(low.data.loops) * 2)
low.data.uv_layers[0].data.foreach_get("uv", uv)
uv = uv.reshape(-1, 2)
xyz = np.array([v.co for v in low.data.vertices])
for part, density in ((trunk, 2.5), (~trunk, 1)):
    flat = solid = 0
    loops = []
    for p, use in zip(low.data.polygons, part):
        if not use:
            continue
        l = list(p.loop_indices)
        loops += l
        w = uv[l]
        flat += abs(np.cross(w[1] - w[0], w[2] - w[0])) / 2 if False else abs((w[1, 0] - w[0, 0]) * (w[2, 1] - w[0, 1]) - (w[1, 1] - w[0, 1]) * (w[2, 0] - w[0, 0])) / 2
        solid += p.area
    uv[loops] *= density * (solid / flat) ** .5
# Keep both groups apart before the final packing.
uv[[l for p, use in zip(low.data.polygons, trunk) if use for l in p.loop_indices]] += (500, 0)
low.data.uv_layers[0].data.foreach_set("uv", uv.ravel())
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=.0022)
bpy.ops.object.mode_set(mode="OBJECT")
low.data.polygons.foreach_set("use_smooth", [True] * len(low.data.polygons))
say("unwrapped")

# Pale, finely fissured bark with darker scars and a little moss below.
mat = bpy.data.materials.new("Fig bark")
mat.use_nodes = True
N, L = mat.node_tree.nodes, mat.node_tree.links
bsdf = N.get("Principled BSDF")
bsdf.inputs["Roughness"].default_value = .9


def node(kind, **values):
    x = N.new(kind)
    for key, value in values.items():
        if hasattr(x, key):
            setattr(x, key, value)
        else:
            x.inputs[key].default_value = value
    return x


radial_in = node("ShaderNodeAttribute", attribute_name="radial")
along_in = node("ShaderNodeAttribute", attribute_name="along")


def grain(scale, stretch, detail=6, rough=.62):
    tex = node("ShaderNodeTexNoise", noise_dimensions="4D", Scale=1, Detail=detail, Roughness=rough)
    s = node("ShaderNodeVectorMath", operation="SCALE")
    s.inputs["Scale"].default_value = scale
    w = node("ShaderNodeMath", operation="MULTIPLY")
    w.inputs[1].default_value = stretch
    L.new(radial_in.outputs["Vector"], s.inputs[0])
    L.new(along_in.outputs["Fac"], w.inputs[0])
    L.new(s.outputs[0], tex.inputs["Vector"])
    L.new(w.outputs[0], tex.inputs["W"])
    return tex.outputs[0]


def ramp(source, stops):
    r = node("ShaderNodeValToRGB")
    e = r.color_ramp.elements
    while len(e) < len(stops):
        e.new(.5)
    for q, (at, c) in zip(e, stops):
        q.position = at
        q.color = (*c, 1) if len(c) == 3 else c
    L.new(source, r.inputs[0])
    return r.outputs[0]


def blend(kind, fac, a, b):
    m = N.new("ShaderNodeMix")
    m.data_type = "RGBA"
    m.blend_type = kind
    m.inputs[0].default_value = fac if isinstance(fac, float) else 1
    if not isinstance(fac, float):
        L.new(fac, m.inputs[0])
    L.new(a, m.inputs[6]) if not isinstance(a, tuple) else setattr(m.inputs[6], "default_value", (*a, 1))
    L.new(b, m.inputs[7]) if not isinstance(b, tuple) else setattr(m.inputs[7], "default_value", (*b, 1))
    return m.outputs[2]


fine = grain(34, 3.2)
wide = grain(9, .9, 5)
crack = grain(21, 1.25, 3, .5)
patch = node("ShaderNodeTexNoise", Scale=1.1, Detail=5)
geo = node("ShaderNodeNewGeometry")
L.new(geo.outputs["Position"], patch.inputs["Vector"])
tone = ramp(fine, [(.26, (.205, .165, .125)), (.5, (.40, .345, .27)), (.74, (.58, .515, .42))])
tone = blend("MULTIPLY", .75, tone, ramp(wide, [(.3, (.5, .46, .43)), (.62, (1.1, 1.06, 1))]))
fissure = ramp(crack, [(.40, (0, 0, 0)), (.47, (1, 1, 1))])
# The trunk is fissured, the upper limbs are smooth and pale.
height = node("ShaderNodeSeparateXYZ")
L.new(geo.outputs["Position"], height.inputs[0])
rough_z = node("ShaderNodeMapRange")
for k, v in enumerate((3.6, 6.6, .66, .2)):
    rough_z.inputs[k + 1].default_value = v
L.new(height.outputs[2], rough_z.inputs[0])
tone = blend("MULTIPLY", rough_z.outputs[0], tone, blend("ADD", 1.0, fissure, (.23, .19, .16)))
tone = blend("MULTIPLY", .8, tone, ramp(patch.outputs[0], [(.33, (.66, .62, .56)), (.66, (1.22, 1.17, 1.1))]))
low_z = node("ShaderNodeMapRange")
for k, v in enumerate((3.2, -.2, 0, .85)):
    low_z.inputs[k + 1].default_value = v
L.new(height.outputs[2], low_z.inputs[0])
moss = node("ShaderNodeMath", operation="MULTIPLY")
L.new(low_z.outputs[0], moss.inputs[0])
L.new(ramp(patch.outputs[0], [(.44, (0, 0, 0)), (.62, (1, 1, 1))]), moss.inputs[1])
tone = blend("MIX", moss.outputs[0], tone, (.082, .098, .036))
ao = node("ShaderNodeAmbientOcclusion", samples=12, Distance=.55)
dark = ramp(ao.outputs["AO"], [(.12, (.2, .175, .15)), (.8, (1, 1, 1))])
tone = blend("MULTIPLY", 1.0, tone, dark)
L.new(tone, bsdf.inputs["Base Color"])
emit = node("ShaderNodeEmission")
L.new(tone, emit.inputs[0])
relief = node("ShaderNodeMath", operation="MULTIPLY_ADD")
relief.inputs[1].default_value = .42
L.new(fine, relief.inputs[0])
L.new(fissure, relief.inputs[2])
bump = node("ShaderNodeBump", Strength=.85, Distance=.021)
L.new(relief.outputs[0], bump.inputs["Height"])
L.new(bump.outputs[0], bsdf.inputs["Normal"])
high.data.materials.append(mat)

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.use_denoising = False
target = bpy.data.materials.new("Bake target")
target.use_nodes = True
low.data.materials.clear()
low.data.materials.append(target)
slot = target.node_tree.nodes.new("ShaderNodeTexImage")
target.node_tree.nodes.active = slot
high.select_set(True)
low.select_set(True)
bpy.context.view_layer.objects.active = low
output = N.get("Material Output")
folder = ROOT / "assets" / "flora"
images = {}
for name, kind, samples, colour in (("talqah", "EMIT", 10, "sRGB"), ("talqahN", "NORMAL", 6, "Non-Color")):
    img = images[name] = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=False)
    img.colorspace_settings.name = colour
    slot.image = img
    scene.cycles.samples = samples
    L.new(emit.outputs[0] if kind == "EMIT" else bsdf.outputs[0], output.inputs[0])
    extra = dict(normal_space="OBJECT", normal_r="POS_X", normal_g="POS_Z", normal_b="NEG_Y") if kind == "NORMAL" else {}
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.07, max_ray_distance=.2, margin=10, use_clear=True, **extra)
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 84 if kind == "EMIT" else 90
    scene.view_settings.view_transform = "Standard" if kind == "EMIT" else "Raw"
    img.filepath_raw = str(folder / (name + ".webp"))
    img.file_format = "WEBP"
    img.save(quality=84 if kind == "EMIT" else 90)
    say("baked", name, (folder / (name + ".webp")).stat().st_size)

# Leafy twigs are too thin for the volume. They use a plain bark tone.
P, F = [], []
for at, a, length, rise in twigs:
    path = curve([(at[0], at[1], at[2], .042), (at[0] + cos(a) * length * .5, at[1] + sin(a) * length * .5, at[2] + rise * .7, .028),
                  (at[0] + cos(a + .2) * length, at[1] + sin(a + .2) * length, at[2] + rise, .01)], 4)
    tube(path, 4, (P, F), False)
    ends.append((path[-1], .62))

me = low.data
me.calc_loop_triangles()
table, pos, tex, idx = {}, [], [], []
layer = me.uv_layers[0].data
for t in me.loop_triangles:
    for v, l in zip(t.vertices, t.loops):
        u = layer[l].uv
        key = (v, round(u.x * 16383), round(u.y * 16383))
        if key not in table:
            table[key] = len(pos)
            c = me.vertices[v].co
            pos.append((c.x, c.z, -c.y))
            tex.append(key[1:])
        idx.append(table[key])
say("mesh", len(pos), "vertices", len(idx) // 3, "triangles")
assert len(pos) < 65536
inside = [p for p in pos if DECK - .36 <= p[1] <= DECK]
worst = max(np.hypot(p[0] - HOLE.x, p[2] + HOLE.y) for p in inside) if inside else 0
say("largest radius inside the roof opening", round(float(worst), 3))
assert worst < 1.335, "trunk touches the deck"
twig = [(p[0], p[2], -p[1]) for p in P]
tri = []
for f in F:
    for k in range(1, len(f) - 1):
        tri += [f[0], f[k], f[k + 1]]


def pack(values, kind, scale=1):
    return base64.b64encode(np.round(np.array(values, float).ravel() * scale).astype(kind).tobytes()).decode()


out = dict(unit=1 / 2600, positions=pack(pos, "<i2", 2600), uv=pack(tex, "<u2"), indices=pack(idx, "<u2"),
           twigs=pack(twig, "<i2", 2600), twigIndices=pack(tri, "<u2"),
           ends=[[round(float(v), 3) for v in (p[0], p[2], -p[1], s)] for p, s in ends])
assert np.abs(np.array(pos)).max() * 2600 < 32767
text = "// Generated by blender/talqah.py. Metres, Y up, base64 little endian.\nexport const talqah = " + json.dumps(out, separators=(",", ":")) + "\n"
(ROOT / "assets" / "blender" / "talqah.mjs").write_text(text, encoding="utf8", newline="\n")
say("wrote", len(text), "bytes")

shown = target.node_tree
image = slot
image.image = images["talqah"]
shown.links.new(image.outputs[0], shown.nodes.get("Principled BSDF").inputs["Base Color"])
high.hide_render = high.hide_viewport = True
for img in images.values():
    img.pack()
bpy.data.objects.remove(high)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "blender" / "Talqah.blend"), compress=True)
say("done")
