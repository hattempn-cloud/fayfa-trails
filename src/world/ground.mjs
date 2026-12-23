import { abs, min, max, floor, clamp, mix, smooth, noise, hypot, sqrt, rng } from '../core.mjs'
import { Network, shoulder } from './network.mjs'
import { shapeGround, pavement, neighbours } from './bazaarPlan.mjs'
import mapped from '../../assets/world/mapped.mjs'
import atlasLayer from '../../assets/world/atlas.mjs'
import { layTrail } from './trail.mjs'
// Two metre lattice over the playable core. It holds the measured relief, the
// weathering below the 30 m resolution of the radar and the road benches.
export const CELL = 2,
  HX = 2400,
  HZ = 2560,
  W = (2 * HX) / CELL + 1,
  H = (2 * HZ) / CELL + 1
// Masks and colours that vary slowly use a four metre lattice.
export const SOFT = 4,
  SW = (2 * HX) / SOFT + 1,
  SH = (2 * HZ) / SOFT + 1
export const limit = { x: 2385, z: 2485 }
// Farm benches: rise in metres, share of each step taken up by its stone face.
export const RISE = 2.3,
  FACE = 0.17,
  WARP = 9
const cubic = (t) => {
  const a = t * t,
    b = a * t
  return [-0.5 * b + a - 0.5 * t, 1.5 * b - 2.5 * a + 1, -1.5 * b + 2 * a + 0.5 * t, 0.5 * b - 0.5 * a]
}
export function bilinear(grid, w, h, step, hx, hz, x, z) {
  const u = clamp((x + hx) / step, 0, w - 1.001),
    v = clamp((z + hz) / step, 0, h - 1.001)
  const i = u | 0,
    j = v | 0,
    k = j * w + i,
    a = u - i,
    b = v - j
  return (grid[k] * (1 - a) + grid[k + 1] * a) * (1 - b) + (grid[k + w] * (1 - a) + grid[k + w + 1] * a) * b
}
export const terraceStep = (h, warp) => {
  const p = (h + warp) / RISE,
    f = p - floor(p),
    t = clamp((f - 1 + FACE) / FACE)
  // Measured from the natural slope, centred so that cut balances fill.
  return RISE * (t * t * (3 - 2 * t) - f + 0.42)
}

export class Ground {
  constructor(pack, {atlas = true, original = false} = {}) {
    this.pack = pack
    this.atlas = atlas && !original
    const patches = this.atlas ? [...mapped, ...atlasLayer] : []
    this.outlines = new Map(patches.map(h=>[h.id,h]))
    this.newPlots = patches.filter(h=>h.id >= 100000)
    this.h = new Float32Array(W * H)
    this.soft = new Uint8Array(SW * SH * 4)
    this.upsample()
    this.weather()
    this.net = new Network(pack.roads, (x, z) => this.base(x, z))
    this.bench()
    this.yard = new Uint8Array(W * H)
    this.pads()
    shapeGround(this, W, H, CELL, HX, HZ)
    this.patches = [(x, z, y) => max(y, pavement(x, z))]
    if(!original) layTrail(this,HX,HZ,W,CELL)
    this.masks()
  }
  // Smooth surface through the DEM samples.
  base(x, z) {
    const { h, n, step, half } = this.pack.inner
    const u = clamp((x + half) / step, 1, n - 3),
      v = clamp((z + half) / step, 1, n - 3)
    const i = floor(u),
      j = floor(v),
      a = cubic(u - i),
      b = cubic(v - j)
    let y = 0
    for (let r = 0; r < 4; r++) {
      const k = (j - 1 + r) * n + i - 1
      y += b[r] * (a[0] * h[k] + a[1] * h[k + 1] + a[2] * h[k + 2] + a[3] * h[k + 3])
    }
    return y
  }
  far(x, z) {
    const { h, n, step, half } = this.pack.outer
    return bilinear(h, n, n, step, half, half, x, z)
  }
  mask(name, x, z) {
    const { data, n, step, half } = this.pack[name]
    return bilinear(data, n, n, step, half - step / 2, half - step / 2, x, z) / 255
  }
  upsample() {
    const { h, n, step, half } = this.pack.inner,
      row = new Float32Array(n)
    const ix = new Int32Array(W),
      wx = new Float32Array(W * 4)
    for (let i = 0; i < W; i++) {
      const u = (i * CELL - HX + half) / step
      ix[i] = floor(u) - 1
      wx.set(cubic(u - floor(u)), i * 4)
    }
    for (let j = 0; j < H; j++) {
      const v = (j * CELL - HZ + half) / step,
        r = floor(v),
        b = cubic(v - r),
        k = (r - 1) * n
      for (let i = 0; i < n; i++)
        row[i] = b[0] * h[k + i] + b[1] * h[k + n + i] + b[2] * h[k + 2 * n + i] + b[3] * h[k + 3 * n + i]
      for (let i = 0, o = j * W; i < W; i++, o++) {
        const q = ix[i]
        this.h[o] =
          wx[i * 4] * row[q] +
          wx[i * 4 + 1] * row[q + 1] +
          wx[i * 4 + 2] * row[q + 2] +
          wx[i * 4 + 3] * row[q + 3]
      }
    }
  }
  // Rock ribs and gullies between the radar samples, strongest on steep ground
  // that nobody farms. They fade out at the rim to meet the outer ranges.
  weather() {
    const N = 512,
      ribs = new Float32Array(N * N),
      lumps = new Float32Array(N * N)
    const wave = (i, j, f) => {
      // Tile by wrapping the lattice at a power of two.
      const m = N / f,
        x = i / f,
        y = j / f,
        a = floor(x),
        b = floor(y)
      const u = x - a,
        v = y - b,
        s = u * u * (3 - 2 * u),
        t = v * v * (3 - 2 * v)
      const q = (c, d) => noise((c % m) + f * 7, (d % m) + f * 13)
      return mix(mix(q(a, b), q(a + 1, b), s), mix(q(a, b + 1), q(a + 1, b + 1), s), t)
    }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = j * N + i
        ribs[k] =
          (0.42 - abs(wave(i, j, 16))) * 3.1 +
          (0.42 - abs(wave(i + 77, j, 8))) * 1.5 +
          (0.4 - abs(wave(i, j + 31, 4))) * 0.7
        lumps[k] = wave(i + 9, j, 32) * 1.7 + wave(i, j, 8) * 0.55
      }
    const { h } = this,
      M = N - 1
    for (let j = 1; j < H - 1; j++) {
      const z = j * CELL - HZ
      let farm = 0,
        farm1 = 0,
        slope = 0,
        slope1 = 0
      for (let i = 0; i < W; i++) {
        const x = i * CELL - HX,
          s = i & 7
        if (!s) {
          farm = i ? farm1 : this.mask('farm', x, z)
          farm1 = this.mask('farm', x + 16, z)
          const g = (a) => {
            const q = j * W + min(W - 2, max(1, a))
            return hypot(h[q + 1] - h[q - 1], j > 2 ? h[q + W] - h[q - W] : 0) / (2 * CELL)
          }
          slope = i ? slope1 : g(i)
          slope1 = g(i + 8)
        }
        const f = mix(farm, farm1, s / 8),
          g = min(1.2, mix(slope, slope1, s / 8))
        const k = (j & M) * N + (i & M),
          k2 = (((j * 3) >> 2) & M) * N + (((i * 3 + j) >> 2) & M)
        const wild = 1 - f * 0.86
        this.h[j * W + i] += ((ribs[k] - 0.9) * wild * g + lumps[k2] * (0.25 + 0.5 * g)) * 1.15
      }
    }
    for (let j = 0; j < H; j++) {
      const z = j * CELL - HZ,
        ez = min(1, (HZ - abs(z)) / 170)
      for (let i = 0; i < W; i++) {
        const x = i * CELL - HX,
          e = min(ez, (HX - abs(x)) / 170)
        if (e >= 1) {
          if (x < 0) i = W - 1 - i
          continue
        }
        const k = j * W + i
        h[k] = mix(this.far(x, z), h[k], smooth(0, 1, e))
      }
    }
  }
  // Cut and fill. Beside the level shoulder the batter may rise or fall only
  // so fast, which leaves the natural hillside untouched a few metres away.
  bench() {
    const { net, h } = this,
      reach = 15
    const gap = (this.gap = new Float32Array(W * H).fill(1e3)),
      level = new Float32Array(W * H),
      // Lowest carriageway close enough to share a grid cell with this vertex.
      cap = new Float32Array(W * H).fill(1e4)
    for (const e of net.edges)
      for (let i = e.from; i < e.to; i++) {
        const ax = net.x[i],
          az = net.z[i],
          dx = net.x[i + 1] - ax,
          dz = net.z[i + 1] - az,
          l2 = dx * dx + dz * dz || 1e-6
        const r = e.half + reach
        const i0 = max(0, Math.ceil((min(ax, ax + dx) - r + HX) / CELL)),
          i1 = min(W - 1, floor((max(ax, ax + dx) + r + HX) / CELL))
        const j0 = max(0, Math.ceil((min(az, az + dz) - r + HZ) / CELL)),
          j1 = min(H - 1, floor((max(az, az + dz) + r + HZ) / CELL))
        for (let b = j0; b <= j1; b++)
          for (let a = i0; a <= i1; a++) {
            const px = a * CELL - HX - ax,
              pz = b * CELL - HZ - az,
              run = (px * dx + pz * dz) / l2,
              t = clamp(run),
              over = (run - t) * l2 ** 0.5,
              ox = px - dx * t,
              oz = pz - dz * t,
              d = sqrt(ox * ox + oz * oz) - e.half,
              k = b * W + a
            const y = mix(net.y[i], net.y[i + 1], t)
            if (d < 2.5 && over > -0.8 && over < 0.8) cap[k] = min(cap[k], y + max(0, d - 2) * 2)
            if (d < gap[k]) {
              gap[k] = d
              level[k] = y
            }
          }
      }
    for (let k = 0; k < gap.length; k++) {
      if (gap[k] >= reach) continue
      const y = level[k] - 0.07,
        d = max(0, gap[k] - shoulder)
      if (!d) h[k] = y
      else {
        // A cut stays level past the line of its retaining wall, so that the
        // 2 m lattice never rises through the face of the wall.
        const bank = clamp(h[k], y - d * 1.75, y + max(0, gap[k] - 3.6) * 2.7)
        h[k] = mix(bank, h[k], smooth(10, 15, gap[k]))
      }
      // Where two roads pass at different levels the ground follows the lower
      // one; a retaining wall carries the edge of the upper road.
      h[k] = min(h[k], cap[k] - 0.07)
    }
  }
  // Level a yard for every house. Roads keep priority over the yards.
  pads() {
    const { data, rows } = this.pack.homes,
      { h, gap } = this
    this.homes = []
    for (let q = 0; q < rows + neighbours.length + this.newPlots.length; q++) {
      const v = data.subarray(q * 7, q * 7 + 7)
      const plot = q >= rows + neighbours.length ? this.newPlots[q - rows - neighbours.length] : this.outlines.get(q)
      const home = plot ? { ...plot } :
        q >= rows
          ? { id: q, ...neighbours[q - rows] }
          : {
              id: q,
              x: v[0] / 10,
              z: v[1] / 10,
              yaw: v[2] / 10000,
              w: v[3] / 10,
              d: v[4] / 10,
              floors: v[5],
              mapped: v[6] === 1,
            }
      const c = Math.cos(home.yaw),
        s = Math.sin(home.yaw),
        r = hypot(home.w, home.d) / 2
      if (!this.inside(home.x, home.z, 90 + r)) continue
      // Take the level a third of the way up from the lowest corner.
      let lo = Infinity,
        hi = -Infinity,
        clear = Infinity
      for (const [a, b] of [
        [0, 0],
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ]) {
        const u = (a * home.w) / 2,
          t = (b * home.d) / 2,
          x = home.x + c * u + s * t,
          z = home.z - s * u + c * t,
          y = this.lattice(x, z)
        lo = min(lo, y)
        hi = max(hi, y)
        const roadHit = this.net.near(x, z, this.hit ?? (this.hit = {}))
        if (plot && roadHit.gap < min(4,clear)) home.verge = roadHit.y
        clear = min(clear, roadHit.gap)
      }
      if (clear < 0.7) continue
      home.y = lo + (hi - lo) * 0.42
      if (clear < 4) home.y = mix((plot ? home.verge : this.hit.y) ?? home.y, home.y, 0.35)
      this.homes.push(home)
      const reach = r + 9,
        i0 = Math.ceil((home.x - reach + HX) / CELL),
        i1 = floor((home.x + reach + HX) / CELL),
        j0 = Math.ceil((home.z - reach + HZ) / CELL),
        j1 = floor((home.z + reach + HZ) / CELL)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const dx = i * CELL - HX - home.x,
            dz = j * CELL - HZ - home.z,
            u = abs(c * dx - s * dz) - home.w / 2,
            t = abs(s * dx + c * dz) - home.d / 2,
            off = max(u, t),
            k = j * W + i
          if (off > 8.5 || gap[k] < shoulder) continue
          const e = max(0, off - 1.9)
          const bank = clamp(h[k], home.y - e * 1.9, home.y + e * 2.4)
          const near = smooth(shoulder, shoulder + 3, gap[k])
          h[k] = mix(h[k], off < 1.9 ? home.y : mix(bank, h[k], smooth(4.5, 8.5, off)), near)
          this.yard[k] = max(this.yard[k], 255 * (1 - smooth(1.5, 5.2, off)))
        }
    }
  }
  // Red: strength of the farm benches. Green: worn soil near roads and homes.
  // Blue: plant cover. Alpha: slow offset that keeps the contours irregular.
  masks() {
    const { soft, gap } = this
    for (let j = 0, k = 0; j < SH; j++)
      for (let i = 0; i < SW; i++, k += 4) {
        const x = i * SOFT - HX,
          z = j * SOFT - HZ,
          cell = min(H - 1, j * 2) * W + min(W - 1, i * 2),
          near = gap[cell],
          yard = this.yard[cell] / 255
        const patch = noise(x * 0.0125 + 9, z * 0.0125) + 0.5 * noise(x * 0.041, z * 0.041 + 5)
        const farm = this.mask('farm', x, z)
        const rim = min(1, (HX - abs(x)) / 200, (HZ - abs(z)) / 200)
        const bench =
          smooth(0.24, 0.42, farm + patch * 0.3) *
          smooth(3, 7.5, near) *
          smooth(0, 1, rim) *
          (1 - smooth(0, 0.35, yard)) *
          (1 - smooth(0.6, 0.92, this.slope(x, z, 3)))
        soft[k] = bench * 255
        soft[k + 1] = 255 * max((1 - smooth(0.6, 6, near)) * 0.85, yard * 0.8)
        soft[k + 2] = 255 * this.mask('lush', x, z)
        const w = noise(x * 0.0091, z * 0.0091 + 3) * 0.7 + noise(x * 0.027 + 4, z * 0.027) * 0.3
        soft[k + 3] = clamp(128 + 127 * w, 0, 255)
      }
  }
  softAt(x, z, c) {
    const u = clamp((x + HX) / SOFT, 0, SW - 1.001),
      v = clamp((z + HZ) / SOFT, 0, SH - 1.001)
    const i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      k = (j * SW + i) * 4 + c,
      s = this.soft,
      r = SW * 4
    return ((s[k] * (1 - a) + s[k + 4] * a) * (1 - b) + (s[k + r] * (1 - a) + s[k + r + 4] * a) * b) / 255
  }
  lattice(x, z) {
    return bilinear(this.h, W, H, CELL, HX, HZ, x, z)
  }
  inside(x, z, pad = 0) {
    return abs(x) < HX - pad && abs(z) < HZ - pad
  }
  // The visible soil, including the farm benches but not the road surface.
  soil(x, z) {
    if (!this.inside(x, z, 0.01)) return this.far(x, z)
    const y = this.lattice(x, z),
      m = this.softAt(x, z, 0)
    return m > 0.004 ? y + m * terraceStep(y, this.softAt(x, z, 3) * WARP) : y
  }
  // Highest walkable surface: soil, asphalt, or a built floor.
  height(x, z, from = Infinity) {
    let y = this.soil(x, z)
    const r = this.net.near(x, z, this.hit ?? (this.hit = {}))
    if (r.gap < 0.6) y = max(y, r.y - max(0, r.gap) * 0.12)
    for (const p of this.patches) y = p(x, z, y, from)
    return y
  }
  onRoad(x, z) {
    return this.net.near(x, z, this.hit ?? (this.hit = {})).gap < 0.15
  }
  normal(x, z, out, r = 0.45) {
    const a = this.height(x - r, z) - this.height(x + r, z),
      b = this.height(x, z - r) - this.height(x, z + r),
      l = Math.hypot(a, 2 * r, b)
    out.x = a / l
    out.y = (2 * r) / l
    out.z = b / l
    return out
  }
  slope(x, z, r = 4) {
    return (
      hypot(
        this.lattice(x + r, z) - this.lattice(x - r, z),
        this.lattice(x, z + r) - this.lattice(x, z - r)
      ) /
      (2 * r)
    )
  }
}
