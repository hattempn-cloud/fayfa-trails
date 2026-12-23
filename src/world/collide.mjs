import { min, max, abs, floor, hypot, sqrt, cos, sin, clamp } from '../core.mjs'
// Upright solids in plan: turned boxes, round towers and wall segments, all
// with a bottom and a top. A 16 m hash keeps every query to a few entries.
const CELL = 16
export class Solids {
  constructor() {
    this.cells = new Map()
    this.list = []
    // Parked and moving cars, and the trunks around the player.
    this.loose = []
    this.stamp = 0
  }
  insert(o, x0, z0, x1, z1) {
    o.seen = 0
    this.list.push(o)
    for (let i = floor(x0 / CELL); i <= floor(x1 / CELL); i++)
      for (let j = floor(z0 / CELL); j <= floor(z1 / CELL); j++) {
        const k = i * 4096 + j
        const c = this.cells.get(k)
        if (c) c.push(o)
        else this.cells.set(k, [o])
      }
    return o
  }
  box(x, z, hw, hd, yaw, y0, y1, extra) {
    const c = cos(yaw),
      s = sin(yaw),
      ex = abs(c) * hw + abs(s) * hd,
      ez = abs(s) * hw + abs(c) * hd
    return this.insert({ t: 0, x, z, hw, hd, c, s, y0, y1, ...extra }, x - ex, z - ez, x + ex, z + ez)
  }
  disc(x, z, r, y0, y1, extra) {
    return this.insert({ t: 1, x, z, r, y0, y1, ...extra }, x - r, z - r, x + r, z + r)
  }
  wall(x0, z0, x1, z1, half, y0, y1, extra) {
    const l = hypot(x1 - x0, z1 - z0) || 1e-3
    return this.insert(
      {
        t: 2,
        x: x0,
        z: z0,
        dx: (x1 - x0) / l,
        dz: (z1 - z0) / l,
        l,
        half,
        y0,
        y1,
        ...extra,
      },
      min(x0, x1) - half,
      min(z0, z1) - half,
      max(x0, x1) + half,
      max(z0, z1) + half
    )
  }
  near(x, z, r, visit) {
    for (const o of this.loose)
      if (abs(o.x - x) < r + 2.6 && abs(o.z - z) < r + 2.6 && o !== this.skip) visit(o)
    const stamp = ++this.stamp
    for (let i = floor((x - r) / CELL); i <= floor((x + r) / CELL); i++)
      for (let j = floor((z - r) / CELL); j <= floor((z + r) / CELL); j++) {
        const c = this.cells.get(i * 4096 + j)
        if (c)
          for (const o of c)
            if (o.seen !== stamp) {
              o.seen = stamp
              visit(o)
            }
      }
  }
  // Signed gap from a point to one solid, with the outward direction.
  gap(o, x, z, out) {
    if (o.t === 1) {
      const dx = x - o.x,
        dz = z - o.z,
        d = hypot(dx, dz) || 1e-6
      out.nx = dx / d
      out.nz = dz / d
      return d - o.r
    }
    if (o.t === 2) {
      const u = clamp((x - o.x) * o.dx + (z - o.z) * o.dz, 0, o.l),
        dx = x - o.x - o.dx * u,
        dz = z - o.z - o.dz * u,
        d = hypot(dx, dz)
      if (d > 1e-5) {
        out.nx = dx / d
        out.nz = dz / d
      } else {
        out.nx = -o.dz
        out.nz = o.dx
      }
      return d - o.half
    }
    const dx = x - o.x,
      dz = z - o.z,
      u = o.c * dx - o.s * dz,
      v = o.s * dx + o.c * dz,
      a = abs(u) - o.hw,
      b = abs(v) - o.hd
    let nu = 0,
      nv = 0,
      d
    if (a > 0 && b > 0) {
      d = sqrt(a * a + b * b)
      nu = (a / d) * (u < 0 ? -1 : 1)
      nv = (b / d) * (v < 0 ? -1 : 1)
    } else if (a > b) {
      d = a
      nu = u < 0 ? -1 : 1
    } else {
      d = b
      nv = v < 0 ? -1 : 1
    }
    out.nx = o.c * nu + o.s * nv
    out.nz = -o.s * nu + o.c * nv
    return d
  }
  // Push a standing cylinder out of everything it overlaps.
  push(p, r, y0, y1, pad = 0.35) {
    const hit = this.tmp ?? (this.tmp = {})
    let touched = null
    for (let pass = 0; pass < 3; pass++) {
      let moved = false
      this.near(p.x, p.z, r, (o) => {
        if (y0 + pad >= o.y1 || y1 <= o.y0) return
        const g = this.gap(o, p.x, p.z, hit) - r
        if (g < 0) {
          p.x -= hit.nx * g
          p.z -= hit.nz * g
          touched = { nx: hit.nx, nz: hit.nz, o }
          moved = true
        }
      })
      if (!moved) break
    }
    return touched
  }
  // Highest flat top that a foot at (x, z) can stand on.
  top(x, z, limit) {
    const hit = this.tmp ?? (this.tmp = {})
    let y = -Infinity
    this.near(x, z, 0.05, (o) => {
      if (o.y1 <= limit && o.y1 > y && this.gap(o, x, z, hit) < 0.04) y = o.y1
    })
    return y
  }
  // First solid along a ray; used to keep the chase camera outdoors.
  ray(x, y, z, dx, dy, dz, length, step = 0.35) {
    const hit = this.tmp ?? (this.tmp = {})
    for (let d = step; d < length; d += step) {
      let inside = false
      const py = y + dy * d
      this.near(x + dx * d, z + dz * d, 0.2, (o) => {
        if (!inside && py > o.y0 && py < o.y1 && this.gap(o, x + dx * d, z + dz * d, hit) < 0.18)
          inside = true
      })
      if (inside) return d - step
    }
    return length
  }
}
