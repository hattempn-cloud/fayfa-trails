import { V, abs, min, max, clamp, sqrt, hypot, sin, cos, damp, exp } from '../core.mjs'
// First person movement. Direction keys and the view are independent: the
// intent is normalised in the plane, then turned by the view's heading.
export const EYE = 1.66,
  TALL = 1.78,
  WAIST = 0.3
const STEP = 0.46,
  CLIMB = 2.75,
  GRAVITY = 17
export class Walker {
  constructor(ground, solids) {
    this.ground = ground
    this.solids = solids
    this.p = V()
    this.v = V()
    this.yaw = 0
    this.pitch = 0
    this.eye = EYE
    this.climb = 0
    this.stride = 0
    this.previous = V()
    this.grounded = true
    this.n = V(0, 1, 0)
  }
  place(x, z, yaw = this.yaw) {
    this.p.set(x, this.floor(x, z, Infinity), z)
    this.previous.copy(this.p)
    this.v.set(0, 0, 0)
    this.yaw = yaw
    this.climb = 0
    this.lift = 0
    this.eye = EYE
  }
  floor(x, z, from) {
    const y = this.ground.height(x, z, from)
    return max(y, this.solids.top(x, z, from === Infinity ? y + 0.6 : from + STEP))
  }
  look(dx, dy) {
    this.yaw += dx
    this.pitch = clamp(this.pitch + dy, -1.45, 1.45)
  }
  step({ x = 0, y = 0, run = false }, dt) {
    const { p, v } = this
    this.previous.copy(p)
    const m = hypot(x, y)
    if (m > 1) {
      x /= m
      y /= m
    }
    const amount = min(1, m)
    if (this.climb > 0) {
      // Haul up over a terrace wall, then continue walking.
      this.climb = max(0, this.climb - dt)
      const t = 1 - this.climb / this.haul.time,
        rise = min(1, t * 1.35),
        go = clamp((t - 0.42) / 0.58)
      p.y = this.haul.y0 + (this.haul.y1 - this.haul.y0) * rise * rise * (3 - 2 * rise)
      p.x = this.haul.x0 + (this.haul.x1 - this.haul.x0) * go
      p.z = this.haul.z0 + (this.haul.z1 - this.haul.z0) * go
      v.set(0, 0, 0)
      return
    }
    // y is forward, x is to the right of the view.
    const s = sin(this.yaw),
      c = cos(this.yaw),
      wx = s * y + c * x,
      wz = -c * y + s * x
    let pace = run ? 6.1 : 2.55
    // Uphill is slower.
    const ahead = this.floor(p.x + wx * 0.6, p.z + wz * 0.6, p.y) - p.y
    if (ahead > 0) pace *= 1 - 0.42 * clamp(ahead / 0.6)
    const k = amount > 0.02 ? 11 : 16
    v.x = damp(v.x, wx * pace, k, dt)
    v.z = damp(v.z, wz * pace, k, dt)
    if (amount <= 0.02 && hypot(v.x, v.z) < 0.04) v.x = v.z = 0
    const speed = hypot(v.x, v.z)
    const from = p.y
    const parts = max(1, Math.ceil((speed * dt) / 0.12))
    for (let i = 0; i < parts; i++) {
      const ox = p.x,
        oz = p.z
      p.x += (v.x * dt) / parts
      p.z += (v.z * dt) / parts
      this.solids.push(p, WAIST, p.y, p.y + TALL, STEP)
      const y1 = this.floor(p.x, p.z, p.y),
        d = hypot(p.x - ox, p.z - oz)
      const rise = y1 - p.y
      if (rise > STEP + d * 1.2 || (rise > 0.05 && rise / max(d, 0.004) > 2.4 && this.wallAhead(p, v))) {
        // Too steep to walk. Slide along it, or climb if it is a field wall.
        p.x = ox
        p.z = oz
        if (this.grounded && amount > 0.5 && this.tryClimb(wx, wz)) return
        this.slide(p, (v.x * dt) / parts, (v.z * dt) / parts)
      }
    }
    const b = 2380
    p.x = clamp(p.x, -b, b)
    p.z = clamp(p.z, -b - 100, b + 100)
    const y1 = this.floor(p.x, p.z, p.y)
    if (p.y > y1 + (this.grounded ? 0.55 : 0.02)) {
      this.grounded = false
      this.vy = (this.vy ?? 0) - GRAVITY * dt
      p.y = max(y1, p.y + this.vy * dt)
      if (p.y === y1) this.land()
    } else {
      if (!this.grounded) this.land()
      p.y = y1
      this.vy = 0
    }
    // Smooth the eye over steps instead of jumping with each tread.
    this.lift = clamp((this.lift ?? 0) + (from - p.y) * (this.grounded ? 1 : 0), -0.7, 0.7) * exp(-10 * dt)
    this.speed = hypot(p.x - this.previous.x, p.z - this.previous.z) / dt
    if (this.grounded) this.stride += this.speed * dt
  }
  land() {
    this.grounded = true
    this.thump = min(1, abs(this.vy ?? 0) / 9)
    this.vy = 0
  }
  wallAhead(p, v) {
    const l = hypot(v.x, v.z) || 1
    return this.floor(p.x + (v.x / l) * 0.35, p.z + (v.z / l) * 0.35, p.y + CLIMB) - p.y > STEP + 0.12
  }
  slide(p, dx, dz) {
    const n = this.ground.normal(p.x + dx * 4, p.z + dz * 4, this.n, 0.3),
      l = hypot(n.x, n.z)
    if (l < 0.05) return
    const tx = -n.z / l,
      tz = n.x / l,
      along = dx * tx + dz * tz,
      x = p.x + tx * along,
      z = p.z + tz * along
    if (this.floor(x, z, p.y) - p.y < STEP) {
      p.x = x
      p.z = z
    }
  }
  tryClimb(wx, wz) {
    const { p } = this,
      l = hypot(wx, wz) || 1
    for (const d of [0.55, 0.8, 1.1, 1.45]) {
      const x = p.x + (wx / l) * d,
        z = p.z + (wz / l) * d,
        y = this.ground.height(x, z, p.y + CLIMB),
        rise = y - p.y
      if (rise < STEP || rise > CLIMB) continue
      const next = this.ground.height(x + (wx / l) * 0.4, z + (wz / l) * 0.4, y + 1)
      if (next - y > 0.3) continue
      const q = { x, z }
      if (this.solids.push(q, WAIST, y, y + TALL, STEP)) return false
      this.haul = {
        x0: p.x,
        z0: p.z,
        y0: p.y,
        x1: x,
        z1: z,
        y1: y,
        time: 0.35 + rise * 0.24,
      }
      this.climb = this.haul.time
      this.lift = 0
      return true
    }
    return false
  }
}
