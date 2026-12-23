"""Run blender -b --factory-startup --python blender/souq_stone.py -- wall
and once more with pave. The two runs are independent.

Split slate as laid in Al Nafiah market: walls of large grey and rust coloured
slabs packed with thin shims, and paving of irregular flags in sandy mortar.
Proportions and colours follow the owner's night photographs of the market.
The layout is generated here; the grain inside each stone is taken from the
Poly Haven slate scan (CC0) that is already in assets/materials. Both tiles
repeat without a seam. Wall 3.2 m, paving 4.2 m across.
"""
import bpy
import sys
import time
import numpy as np
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "materials"
T0 = time.time()
N = 2048
PART = sys.argv[-1]
assert PART in ("wall", "pave")
rng = np.random.default_rng(7319)


def say(*a):
    print("[stone %5.1fs]" % (time.time() - T0), *a, flush=True)


def load(name):
    img = bpy.data.images.load(str(OUT / name))
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)[..., :3]


def save(name, rgb, quality):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=False)
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px.ravel())
    path = OUT / (name + ".webp")
    img.filepath_raw = str(path)
    img.file_format = "WEBP"
    img.save(quality=quality)
    say(name, path.stat().st_size, "bytes, mean", (rgb.reshape(-1, 3) ** 2.2).mean(0).round(4))


def fbm(cells, octaves=5, gain=.55):
    """Seamless value noise around zero, about -1 to 1."""
    out, amp, total = np.zeros((N, N), np.float32), 1., 0.
    for o in range(octaves):
        c = cells * 2 ** o
        if c > N // 2:
            break
        g = rng.uniform(-1, 1, (c, c)).astype(np.float32)
        t = np.arange(N) * c / N
        i = t.astype(int)
        f = (t - i).astype(np.float32)
        f = f * f * (3 - 2 * f)
        j = (i + 1) % c
        row = g[:, i] * (1 - f) + g[:, j] * f
        out += amp * (row[i] * (1 - f[:, None]) + row[j] * f[:, None])
        total += amp
        amp *= gain
    return out / total * 1.8


def tiles(size, stretch, count, spread, warp, aspect):
    """Angular cells: owner, distance to the nearest joint in metres, weight of each cell."""
    # Even scatter by best candidate.
    pts = [rng.uniform(0, size, 2)]
    for _ in range(count - 1):
        c = rng.uniform(0, size, (14, 2))
        d = np.abs(c[:, None] - np.array(pts)[None])
        d = np.minimum(d, size - d) * (1, stretch)
        pts.append(c[np.argmax((d ** 2).sum(-1).min(1))])
    pts = np.array(pts, np.float32)
    # A few broad slabs among many small ones, each long in its own direction.
    weight = ((rng.uniform(0, 1, count) ** 2.2 * 2 - .7) * spread).astype(np.float32)
    turn = rng.uniform(-np.pi, np.pi, count)
    long = np.exp(rng.uniform(-aspect, aspect, count))
    axis = (np.arange(N, dtype=np.float32) + .5) * size / N
    X, Y = np.meshgrid(axis, axis)
    X = X + warp * fbm(9, 5)
    Y = Y + warp * fbm(9, 5)
    best = np.full((4, N, N), 1e9, np.float32)
    who = np.zeros((4, N, N), np.int16)
    # A stone only competes inside a window of a few spacings around it.
    reach = int(N * 2.6 / np.sqrt(count / stretch))
    for number, (px, py) in enumerate(pts):
        cut = np.ix_((int(py * N / size) + np.arange(-int(reach / stretch), int(reach / stretch))) % N,
                     (int(px * N / size) + np.arange(-reach, reach)) % N)
        near, own = best[(slice(None), *cut)], who[(slice(None), *cut)]
        k = np.full(near.shape[1:], number, np.int16)
        dx = (X[cut] - px + size / 2) % size - size / 2
        dy = ((Y[cut] - py + size / 2) % size - size / 2) * stretch
        c, s = np.cos(turn[number]), np.sin(turn[number])
        d = ((dx * c - dy * s) * long[number]) ** 2 + ((dx * s + dy * c) / long[number]) ** 2 - weight[number]
        for r in range(4):
            m = d < near[r]
            if not m.any():
                break
            old, oldw = near[r].copy(), own[r].copy()
            near[r][m], own[r][m] = d[m], k[m]
            d, k = np.where(m, old, d), np.where(m, oldw, k)
        best[(slice(None), *cut)], who[(slice(None), *cut)] = near, own
    gap = np.full((N, N), 1e9, np.float32)
    k = N / size / 2
    for r in (1, 2, 3):
        f = best[r] - best[0]
        gx, gy = (np.roll(f, -1, 1) - np.roll(f, 1, 1)) * k, (np.roll(f, -1, 0) - np.roll(f, 1, 0)) * k
        g = np.hypot(gx, gy)
        # Steady the slope across the crease, where it is measured on both sides.
        for q in (2, 5):
            g = np.maximum(g, np.maximum(np.roll(g, q, 0), np.roll(g, -q, 0)) * .8)
            g = np.maximum(g, np.maximum(np.roll(g, q, 1), np.roll(g, -q, 1)) * .8)
        gap = np.minimum(gap, f / np.maximum(g, .05))
    return who[0], gap, weight


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


scan = load("slate_Diffuse.jpg")
scanN = load("slate_nor_gl.jpg")
lum = (scan @ np.array((.3, .59, .11), np.float32))
lum = lum / lum.mean()
say("scan", scan.shape)


def grain(owner, size, metres, turn):
    """A piece of the scan for every stone, at its own offset and heading."""
    count = owner.max() + 1
    h, w = lum.shape
    axis = (np.arange(N, dtype=np.float32) + .5) * size / N
    X, Y = np.meshgrid(axis, axis)
    ang = rng.normal(0, turn, count)
    c, s = np.cos(ang)[owner], np.sin(ang)[owner]
    ox, oy = rng.uniform(0, 1, count)[owner], rng.uniform(0, 1, count)[owner]
    u = ((X * c - Y * s) / metres + ox) % 1
    v = ((X * s + Y * c) / metres + oy) % 1
    iu, iv = (u * w).astype(int) % w, (v * h).astype(int) % h
    n = scanN[iv, iu] * 2 - 1
    nx, ny = n[..., 0] * c + n[..., 1] * s, -n[..., 0] * s + n[..., 1] * c
    return lum[iv, iu], nx, ny


def slope(height, size):
    k = N / size / 2
    return (np.roll(height, 1, 1) - np.roll(height, -1, 1)) * k, (np.roll(height, 1, 0) - np.roll(height, -1, 0)) * k


def finish(name, tone, height, size, nx, ny, detail, strength):
    gx, gy = slope(height, size)
    x, y = gx * strength + nx * detail, gy * strength + ny * detail
    l = 1 / np.sqrt(x * x + y * y + 1)
    # Occlusion travels in the unused blue channel.
    low = height
    for r in (4, 9, 17):
        low = (np.roll(low, r, 0) + np.roll(low, -r, 0) + np.roll(low, r, 1) + np.roll(low, -r, 1)) / 4
    ao = np.clip(1 - np.maximum(0, low - height) * 34, .3, 1)
    save(name, tone, 86)
    save(name + "N", np.stack((x * l * .5 + .5, y * l * .5 + .5, ao), -1), 90)


def srgb(*c):
    return np.array(c, np.float32) / 255


if PART == "wall":
    size = 3.2
    owner, gap, weight = tiles(size, 1.2, 104, .1, .009, .11)
    count = owner.max() + 1
    palette = np.stack([srgb(115, 111, 103), srgb(98, 96, 92), srgb(128, 119, 103), srgb(142, 126, 100), srgb(126, 104, 80), srgb(143, 137, 125)])
    pick = rng.choice(6, count, p=(.27, .2, .24, .13, .07, .09))
    stone = palette[pick] * rng.uniform(.84, 1.12, (count, 1))
    g, nx, ny = grain(owner, size, 1.1, .3)
    # Rust and weathering break across one slab and spare the next.
    field = fbm(5, 7, .62)
    stain = smooth(.12, .42, field + rng.uniform(-.55, .3, count)[owner])
    pale = smooth(.2, .5, fbm(8, 7, .6) + rng.uniform(-.6, .2, count)[owner])
    tone = stone[owner]
    tone = tone + (srgb(141, 111, 74) - tone) * .42 * stain[..., None]
    tone = tone + (srgb(152, 144, 129) - tone) * .36 * pale[..., None]
    tone = tone * (.3 + .72 * np.clip(g, .1, 2.1) ** 1.15)[..., None]
    tone *= (1 + .13 * fbm(48, 5, .7))[..., None]
    # Split faces come away in thin sheets, which leaves small steps.
    sheet = fbm(6, 7, .6) * 3.2 + rng.uniform(0, 1, count)[owner]
    layer = np.floor(sheet) + smooth(.86, 1, sheet % 1)
    layer = (layer - layer.min()) / (layer.max() - layer.min())
    # Tight joints in places, elsewhere a hand of slivers wedged between slabs.
    # The smallest cells are the wedges between slabs, packed with slivers.
    wedge = (weight < np.quantile(weight, .36))[owner[...]].astype(np.float32)
    width = .0012 + .009 * smooth(.1, .7, fbm(7, 4) + rng.uniform(-.25, .25, count)[owner])
    inside = smooth(0, .0045, gap - width) * (1 - wedge)
    # Flat shims packed in the wider joints.
    yy = np.arange(N, dtype=np.float32)[:, None] * np.ones((1, N), np.float32) * size / N
    beds = np.cumsum(rng.uniform(.4, 1.7, 190))
    beds = np.concatenate(([0], beds / beds[-1] * size))
    level = (yy + .02 * fbm(7, 5)) % size
    row = np.clip(np.searchsorted(beds, level) - 1, 0, 189)
    shim = np.abs((level - beds[row]) / (beds[row + 1] - beds[row]) - .5) * 2
    # Slivers of a hand's length, staggered from bed to bed.
    along = (np.arange(N)[None, :] * size / N + rng.uniform(0, size, 190)[row]) % size / size * 20
    piece = np.floor(along).astype(int) % 20
    shim = np.maximum(shim, smooth(.86, 1, np.abs(along % 1 - .5) * 2))
    shade = rng.uniform(.5, 1.05, (190, 20)).astype(np.float32)[row, piece]
    packed = np.maximum(wedge * smooth(0, .003, gap), smooth(.0065, .009, width))
    filler = srgb(112, 105, 92) * (shade * (.2 + .8 * (1 - shim ** 5)))[..., None] * (1 + .2 * fbm(90, 3))[..., None]
    filler = srgb(43, 40, 36) * (1 - packed[..., None]) + filler * packed[..., None]
    tone = filler * (1 - inside[..., None]) + tone * inside[..., None]
    # Grime gathers just inside each arris.
    tone *= (1 - .15 * (1 - smooth(0, .03, gap - width)) * inside)[..., None]
    tone *= (1 + .09 * fbm(3, 4))[..., None]
    edge = smooth(0, .0075, gap - width)
    height = .012 * edge * rng.uniform(.5, 1.3, count)[owner] + .013 * layer * inside + .006 * (1 - shim ** 3) * packed * (1 - inside)
    tilt = rng.normal(0, .055, (count, 2))[owner]
    finish("souqWall", tone, height, size, nx + tilt[..., 0] / .8 * inside, ny + tilt[..., 1] / .8 * inside, .8, .8)
else:
    size = 4.2
    owner, gap, weight = tiles(size, 1.0, 100, .11, .02, .12)
    count = owner.max() + 1
    palette = np.stack([srgb(127, 122, 114), srgb(112, 109, 105), srgb(137, 130, 118), srgb(143, 131, 112), srgb(120, 113, 102)])
    stone = palette[rng.choice(5, count, p=(.32, .22, .23, .12, .11))] * rng.uniform(.88, 1.1, (count, 1))
    g, nx, ny = grain(owner, size, 1.5, 2.)
    tone = stone[owner] * (.36 + .66 * np.clip(g, .15, 2.) ** 1.1)[..., None]
    stain = smooth(.05, .6, fbm(4, 7, .6) + rng.uniform(-.4, .3, count)[owner])[..., None]
    tone = tone + (srgb(141, 124, 99) - tone) * .3 * stain
    sheet = fbm(5, 7, .6) * 3 + rng.uniform(0, 1, count)[owner]
    layer = np.floor(sheet) + smooth(.84, 1, sheet % 1)
    layer = (layer - layer.min()) / (layer.max() - layer.min())
    tone *= (1 + .1 * fbm(40, 5, .7))[..., None]
    width = .003 + .019 * smooth(-.3, .8, fbm(9, 5))
    inside = smooth(0, .006, gap - width)
    sand = fbm(300, 2)
    mortar = srgb(124, 111, 92) * (.88 + .1 * sand + .16 * fbm(9, 6))[..., None]
    tone = mortar * (1 - inside[..., None]) + tone * inside[..., None]
    # Feet carry a little of the pale mortar over the arrises.
    dust = (1 - smooth(0, .05, gap - width)) * inside * smooth(-.2, .8, fbm(8, 6))
    tone = tone * (1 - .32 * dust[..., None]) + srgb(134, 121, 101) * .32 * dust[..., None]
    height = .008 * smooth(0, .016, gap - width) * rng.uniform(.5, 1.3, count)[owner] + .006 * layer * inside + .0004 * sand * (1 - inside)
    tilt = rng.normal(0, .014, (count, 2))[owner]
    finish("souqPave", tone, height, size, nx + tilt[..., 0] / .7 * inside, ny + tilt[..., 1] / .7 * inside, .7, 1.0)
say("done")