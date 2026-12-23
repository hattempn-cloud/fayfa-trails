import * as T from 'three'
import { V, abs, min, max, clamp, mix, sqrt, hypot, exp, sin, cos, atan2, smooth, damp } from '../core.mjs'
// Rigid body with four sprung wheels at 120 Hz. Suspension pushes along the
// ground normal; tyres share one friction budget between grip and drive.
export const axle = [-1.4, 1.4],
  track = 0.89,
  RADIUS = 0.365
const MASS = 1380,
  G = 9.81,
  REST = 0.33,
  STIFF = 46000,
  BUMP = 3900
const INERTIA = { x: 1750, y: 2150, z: 620 }
const gears = [3.4, 2.15, 1.52, 1.16, 0.93, 0.77]
export class Vehicle {
  constructor(ground, solids) {
    this.ground = ground
    this.solids = solids
    this.p = V()
    this.q = new T.Quaternion()
    this.v = V()
    this.w = V()
    this.wheels = []
    for (const side of [-1, 1])
      for (const i of [0, 1])
        this.wheels.push({
          side,
          i,
          spin: 0,
          omega: 0,
          length: REST,
          load: 0,
          slip: 0,
          ground: 0,
          surface: 0,
          touch: false,
          n: V(0, 1, 0),
        })
    this.steer = 0
    this.throttle = 0
    this.brake = 0
    this.gear = 1
    this.rpm = 900
    this.speed = 0
    this.impact = 0
    this.f = V()
    this.t = V()
    this.a = V()
    this.b = V()
    this.c = V()
    this.up = V(0, 1, 0)
    this.fwd = V(0, 0, -1)
    this.right = V(1, 0, 0)
    this.previous = { p: V(), q: new T.Quaternion() }
    this.pose = { p: V(), q: new T.Quaternion() }
    this.hit = {}
  }
  place(x, z, yaw) {
    const g = this.ground
    this.q.setFromAxisAngle(V(0, 1, 0), -yaw)
    const f = V(sin(yaw), 0, -cos(yaw)),
      r = V(cos(yaw), 0, sin(yaw))
    const at = (a, b) => g.height(x + f.x * a + r.x * b, z + f.z * a + r.z * b)
    const h = [at(1.4, -0.9), at(1.4, 0.9), at(-1.4, -0.9), at(-1.4, 0.9)]
    f.y = (h[0] + h[1] - h[2] - h[3]) / 5.6
    r.y = (h[1] + h[3] - h[0] - h[2]) / 3.6
    f.normalize()
    r.addScaledVector(f, -r.dot(f)).normalize()
    const u = V().crossVectors(r, f)
    this.q.setFromRotationMatrix(new T.Matrix4().makeBasis(r, u, f.clone().negate()))
    this.p.set(x, (h[0] + h[1] + h[2] + h[3]) / 4 + 0.02, z)
    this.v.set(0, 0, 0)
    this.w.set(0, 0, 0)
    this.previous.p.copy(this.p)
    this.previous.q.copy(this.q)
    for (const w of this.wheels) w.omega = 0
    this.impact = 0
    this.steer = 0
    this.frame()
  }
  get yaw() {
    return atan2(this.fwd.x, -this.fwd.z)
  }
  frame() {
    this.up.set(0, 1, 0).applyQuaternion(this.q)
    this.fwd.set(0, 0, -1).applyQuaternion(this.q)
    this.right.set(1, 0, 0).applyQuaternion(this.q)
  }
  push(force, at) {
    this.f.add(force)
    this.c.subVectors(at, this.com)
    this.t.add(this.c.cross(force))
  }
  // `input`: steer, throttle and brake in [-1, 1], hand brake as boolean.
  step(input, dt) {
    const { p, q, v, w, f, t, a, b, ground } = this
    this.previous.p.copy(p)
    this.previous.q.copy(q)
    this.frame()
    const speed = v.dot(this.fwd)
    this.speed = speed
    const fast = abs(speed)
    // Less lock and a slower rack at speed; it returns to centre faster.
    const lock = mix(0.56, 0.085, smooth(2, 34, fast)),
      want = clamp(input.steer, -1, 1) * lock
    const rack = abs(want) < abs(this.steer) ? 7.5 : mix(5.2, 2.4, smooth(4, 30, fast))
    this.steer = damp(this.steer, want, rack, dt)
    // The brake pedal selects reverse once the car has stopped.
    let drive = clamp(input.throttle, 0, 1),
      stop = clamp(input.brake, 0, 1)
    if (speed < 0.6 && stop > 0.05 && !drive) {
      drive = -stop * 0.62
      stop = 0
    } else if (speed < -0.7 && drive > 0) {
      stop = drive
      drive = 0
    }
    const hold = !drive && !stop && fast < 0.7
    this.throttle = damp(this.throttle, drive, drive ? 7 : 12, dt)
    this.brake = stop
    this.gearbox(fast, dt)
    const top = drive < 0 ? 8 : 46
    const pull = (7800 * (1 - smooth(9, 46, fast)) + 1900) * (fast > top ? 0 : 1) * this.throttle
    this.com = (this.com ?? V()).copy(p).addScaledVector(this.up, 0.42)
    f.set(0, -MASS * G, 0)
    t.set(0, 0, 0)
    const drag = 0.62 * v.length()
    f.addScaledVector(v, -drag - 14)
    const cs = cos(this.steer),
      sn = sin(this.steer)
    let contacts = 0
    for (const wheel of this.wheels) {
      const { side, i } = wheel
      // Mount point, then a ray straight down the strut.
      a.copy(p)
        .addScaledVector(this.right, side * track)
        .addScaledVector(this.fwd, -axle[i])
        .addScaledVector(this.up, RADIUS + REST)
      const reach = REST * 1.75 + RADIUS
      const gx = a.x - this.up.x * (REST + RADIUS),
        gz = a.z - this.up.z * (REST + RADIUS)
      const y = this.surface(gx, gz, a.y)
      const depth = (a.y - y) / max(0.35, this.up.y)
      wheel.ground = y
      wheel.touch = depth < reach
      if (!wheel.touch) {
        wheel.length = min(REST * 1.6, wheel.length + dt * 1.6)
        wheel.load = 0
        wheel.slip = 0
        wheel.omega = damp(wheel.omega, wheel.i ? (this.throttle * fast) / RADIUS : wheel.omega, 1, dt)
        wheel.spin += wheel.omega * dt
        continue
      }
      contacts++
      ground.normal(gx, gz, wheel.n, 0.4)
      const n = wheel.n
      // Terrace faces act as steps, not as ramps that launch the car.
      if (n.y < 0.72) {
        const h = hypot(n.x, n.z)
        n.set((n.x / h) * 0.694, 0.72, (n.z / h) * 0.694)
      }
      const length = clamp(depth - RADIUS, 0.03, REST * 1.75)
      b.set(gx, y, gz)
      // Velocity of the tyre contact.
      const vel = this.c.subVectors(b, this.com)
      const rx = vel.x,
        ry = vel.y,
        rz = vel.z
      vel.set(w.y * rz - w.z * ry, w.z * rx - w.x * rz, w.x * ry - w.y * rx).add(v)
      const vx = vel.x,
        vy = vel.y,
        vz = vel.z
      const closing = vx * n.x + vy * n.y + vz * n.z
      let load = STIFF * (REST * 1.36 - length) - BUMP * clamp(closing, -5, 5)
      if (length < 0.09) load += (0.09 - length) * 260000
      load = clamp(load, 0, 21000)
      wheel.length = length
      wheel.load = load
      // Tyre axes in the plane of the ground.
      const steer = i === 0
      const fx = steer ? this.fwd.x * cs + this.right.x * sn : this.fwd.x,
        fy = steer ? this.fwd.y * cs + this.right.y * sn : this.fwd.y,
        fz = steer ? this.fwd.z * cs + this.right.z * sn : this.fwd.z
      const k = fx * n.x + fy * n.y + fz * n.z
      let lx = fx - n.x * k,
        ly = fy - n.y * k,
        lz = fz - n.z * k
      const ll = sqrt(lx * lx + ly * ly + lz * lz) || 1
      lx /= ll
      ly /= ll
      lz /= ll
      const sx = ly * n.z - lz * n.y,
        sy = lz * n.x - lx * n.z,
        sz = lx * n.y - ly * n.x
      const along = vx * lx + vy * ly + vz * lz,
        across = vx * sx + vy * sy + vz * sz
      const paved = ground.net.near(gx, gz, this.hit).gap < 0.4
      wheel.surface = paved ? (this.hit.edge.cls === 6 ? 1 : 0) : 2
      const grip = (paved ? 1.02 - (this.wet ?? 0) * 0.24 : 0.7) * load
      // Lateral force saturates with slip angle.
      const angle = across / max(2.4, abs(along) * 0.9 + 1.4)
      let side_ = -grip * clamp(angle * 7.2, -1, 1) * (1 - 0.16 * smooth(0.25, 0.8, abs(angle)))
      let long = 0
      const share = 0.25
      if (this.throttle) long += pull * (i ? 0.31 : 0.19)
      if (stop) long -= clamp(along * 3, -1, 1) * stop * (i ? 2700 : 4300)
      if (hold) long -= clamp(along * 9000, -5200, 5200) * share * 4 * 0.5
      if (!this.throttle && !stop) long -= clamp(along, -1, 1) * (paved ? 65 : 230)
      if (input.hand && i) {
        long -= clamp(along * 2, -1, 1) * grip * 0.8
        side_ *= 0.42
      }
      if (fast < 1.2 && !this.throttle) side_ = clamp(-across * 9000 * share * 2, -grip, grip)
      const used = hypot(side_, long)
      if (used > grip) {
        const s = grip / used
        side_ *= s
        long *= s
      }
      wheel.slip = clamp(
        max(abs(across) / 7, used > grip ? (used / grip - 1) * 0.5 : 0, input.hand && i ? fast / 14 : 0)
      )
      const cut = input.hand && i ? 0 : along / RADIUS
      wheel.omega = damp(wheel.omega, cut, 25, dt)
      wheel.spin += wheel.omega * dt
      this.c.set(
        lx * long + sx * side_ + n.x * load,
        ly * long + sy * side_ + n.y * load,
        lz * long + sz * side_ + n.z * load
      )
      const force = this.a.copy(this.c)
      // Apply tyre forces near the roll centre so the car leans but stays flat.
      b.y = mix(b.y, this.com.y, 0.52)
      this.push(force, b)
    }
    this.grounded = contacts
    // Anti-roll bars.
    for (const i of [0, 1]) {
      const L = this.wheels[i],
        R = this.wheels[2 + i]
      if (L.touch && R.touch) {
        const k = clamp((R.length - L.length) * 17000, -5000, 5000)
        this.t.addScaledVector(this.fwd, k * track)
      }
    }
    v.addScaledVector(f, dt / MASS)
    // Torque in body axes keeps the inertia diagonal.
    const inv = (this.inv ?? (this.inv = new T.Quaternion())).copy(q).invert()
    t.applyQuaternion(inv)
    t.set((t.x / INERTIA.x) * dt, (t.y / INERTIA.y) * dt, (t.z / INERTIA.z) * dt).applyQuaternion(q)
    w.add(t)
    w.multiplyScalar(exp(-(contacts ? 1.5 : 0.35) * dt))
    // Hold still on a slope when nobody touches the pedals.
    if (hold && contacts > 2 && v.lengthSq() < 0.09) {
      v.multiplyScalar(exp(-24 * dt))
      w.multiplyScalar(exp(-12 * dt))
    }
    const wl = w.length()
    if (wl > 5) w.multiplyScalar(5 / wl)
    if (v.length() > 62) v.setLength(62)
    p.addScaledVector(v, dt)
    const h = dt / 2,
      { x, y: qy, z, w: qw } = q
    q.x += h * (w.x * qw + w.y * z - w.z * qy)
    q.y += h * (w.y * qw + w.z * x - w.x * z)
    q.z += h * (w.z * qw + w.x * qy - w.y * x)
    q.w += h * (-w.x * x - w.y * qy - w.z * z)
    q.normalize()
    // Rotation is about the centre of mass, not the wheel plane.
    this.frame()
    const shift = this.a.copy(this.com).addScaledVector(v, dt).addScaledVector(this.up, -0.42)
    p.copy(shift)
    this.collide(dt)
    this.guard()
  }
  surface(x, z, from) {
    const y = this.ground.height(x, z, from)
    if (!this.solids) return y
    // Kerbs, steps and low platforms count as ground.
    const top = this.solids.top(x, z, this.p.y + 0.42)
    return max(y, top)
  }
  gearbox(fast, dt) {
    if (this.throttle < -0.05) this.gear = -1
    else if (this.gear < 1) this.gear = 1
    const ratio = this.gear < 0 ? 3.1 : gears[this.gear - 1],
      target = max(850, (fast / RADIUS) * ratio * 3.9 * 9.55 * 0.62)
    if (this.gear > 0) {
      if (target > 6300 && this.gear < 6) this.gear++
      else if (target < 2300 && this.gear > 1) this.gear--
    }
    const free = this.grounded ? target : target + this.throttle * 1800
    this.rpm = damp(this.rpm, clamp(free + abs(this.throttle) * 260, 850, 7600), 11, dt)
  }
  // Five spheres along the body against walls, houses and trees.
  collide() {
    if (!this.solids) return
    const { p, v, w, a } = this,
      hit = this.hit
    for (const [along, across] of [
      [2.02, -0.55],
      [2.02, 0.55],
      [0.7, -0.56],
      [0.7, 0.56],
      [-0.7, -0.56],
      [-0.7, 0.56],
      [-2.02, -0.55],
      [-2.02, 0.55],
    ]) {
      const cx = p.x + this.fwd.x * along + this.right.x * across,
        cz = p.z + this.fwd.z * along + this.right.z * across,
        cy = p.y + this.fwd.y * along + this.right.y * across + 0.55
      const r = 0.4
      this.solids.near(cx, cz, r, (o) => {
        if (cy + 0.75 < o.y0 || cy - 0.1 > o.y1) return
        const g = this.solids.gap(o, cx, cz, hit) - r
        if (g >= 0) return
        const { nx, nz } = hit
        p.x -= nx * g * 0.9
        p.z -= nz * g * 0.9
        const rx = cx - p.x,
          rz = cz - p.z
        const vx = v.x + w.y * rz,
          vz = v.z - w.y * rx
        const vn = vx * nx + vz * nz
        if (vn >= 0) return
        const arm = rz * nx - rx * nz
        const inv = 1 / MASS + (arm * arm) / INERTIA.y / 1.3
        const j = (-1.16 * vn) / inv
        v.x += (nx * j) / MASS
        v.z += (nz * j) / MASS
        w.y += (arm * j) / INERTIA.y / 1.3
        // Scrape along the wall.
        const tx = -nz,
          tz = nx,
          vt = vx * tx + vz * tz,
          s = clamp(-vt * 0.12, -abs(vn) * 0.35, abs(vn) * 0.35)
        v.x += tx * s
        v.z += tz * s
        this.impact = max(this.impact, -vn)
      })
    }
  }
  // Never let the body sink through the hillside.
  guard() {
    const { p, v } = this
    const y = this.ground.height(p.x, p.z, p.y + 2)
    if (p.y < y - 0.12) {
      p.y = y - 0.12
      if (v.y < 0) v.y *= -0.05
    }
    const b = 2350
    p.x = clamp(p.x, -b, b)
    p.z = clamp(p.z, -b - 100, b + 100)
    if (!Number.isFinite(p.x + p.y + p.z + this.q.x + v.x)) this.lost = true
  }
  get overturned() {
    return this.up.y < 0.35
  }
  blend(alpha) {
    this.pose.p.lerpVectors(this.previous.p, this.p, alpha)
    this.pose.q.slerpQuaternions(this.previous.q, this.q, alpha)
    return this.pose
  }
}
