import { V, sin, cos, atan2, hypot, min, max, clamp, damp, rng, floor, wrap, abs } from '../core.mjs'
import * as T from 'three'
import { Car } from '../auto.mjs'
// A few cars keep to the right of the main roads near the player. They slow
// for bends, for each other and for whoever stands in the lane.
export class Traffic {
  constructor(scene, ground) {
    this.scene = scene
    this.ground = ground
    this.net = ground.net
    this.cars = []
    this.r = rng(4417)
    for (let i = 0; i < 5; i++) this.r()
    this.m = new T.Matrix4()
  }
  count(n) {
    while (this.cars.length < n) {
      const i = this.cars.length,
        car = new Car(this.scene, [1, 7, 4, 5, 0, 2][i % 6], false, false, i + 1, (i + 1) % 3)
      car.livery(0)
      car.stripes.visible = false
      car.g.visible = false
      this.cars.push({
        car,
        e: null,
        s: 0,
        dir: 1,
        v: 0,
        spin: 0,
        p: V(),
        yaw: 0,
        box: { t: 0, hw: 0.95, hd: 2.3, c: 1, s: 0, y0: 0, y1: 0, x: 0, z: 0 },
      })
    }
    for (const c of this.cars.splice(n)) this.scene.remove(c.car.g)
  }
  spawn(c, eye, far) {
    const net = this.net
    for (let k = 0; k < 12; k++) {
      const e = net.edges[floor(this.r() * net.edges.length)]
      if (e.cls > 2 || e.length < 60) continue
      const s = this.r() * e.length,
        p = net.at(e, s),
        d = hypot(p.x - eye.x, p.z - eye.z)
      if (d < far || d > 620) continue
      if (this.cars.some((o) => o !== c && o.e && hypot(o.p.x - p.x, o.p.z - p.z) < 60)) continue
      Object.assign(c, { e, s, dir: this.r() < 0.5 ? 1 : -1, v: 6, fresh: false })
      return true
    }
    return false
  }
  lane(c, s) {
    const p = this.net.at(c.e, c.dir > 0 ? s : c.e.length - s),
      dx = p.dx * c.dir,
      dz = p.dz * c.dir,
      o = min(1.55, c.e.half * 0.48)
    return { x: p.x - dz * o, z: p.z + dx * o, dx, dz }
  }
  update(eye, player, dt, seconds, cam) {
    for (const c of this.cars) {
      if (!c.e || hypot(c.p.x - eye.x, c.p.z - eye.z) > 700) {
        c.car.g.visible = false
        c.e = null
        if (!this.spawn(c, eye, seconds < 3 ? 70 : 240)) continue
      }
      const net = this.net
      const here = this.lane(c, c.s)
      const ahead = this.lane(c, min(c.e.length, c.s + 9))
      const bend = abs(wrap(atan2(ahead.dx, -ahead.dz) - atan2(here.dx, -here.dz)))
      let want = c.e.cls ? 8 : 11
      want *= 1 - clamp(bend / 1.1) * 0.62
      const wary = (x, z, reach) => {
        const ox = x - c.p.x,
          oz = z - c.p.z,
          f = ox * here.dx + oz * here.dz,
          s = abs(-ox * here.dz + oz * here.dx)
        if (f > 0 && f < reach && s < 2.1) want = min(want, max(0, (f - 6.5) * 0.7))
      }
      for (const o of player) wary(o.x, o.z, 26)
      for (const o of this.cars) if (o !== c && o.e) wary(o.p.x, o.p.z, 22)
      c.v = want < c.v ? max(want, c.v - 7 * dt) : min(want, c.v + 1.8 * dt)
      c.s += c.v * dt
      if (c.s >= c.e.length) {
        // Prefer to carry on along the main road.
        const n = net.nodes[c.dir > 0 ? c.e.b : c.e.a],
          rest = c.s - c.e.length
        const options = n.links.filter((l) => net.edges[l.edge] !== c.e && net.edges[l.edge].cls < 4)
        options.sort((a, b) => net.edges[a.edge].cls - net.edges[b.edge].cls)
        if (!options.length) {
          c.e = null
          continue
        }
        const l = options[this.r() < 0.72 ? 0 : floor(this.r() * options.length)]
        c.e = net.edges[l.edge]
        c.dir = l.end ? -1 : 1
        c.s = min(rest, c.e.length * 0.5)
      }
      const q = this.lane(c, c.s),
        g = this.ground
      c.p.x = damp(c.p.x, q.x, c.fresh ? 9 : 1e3, dt)
      c.p.z = damp(c.p.z, q.z, c.fresh ? 9 : 1e3, dt)
      const yaw = atan2(q.dx, -q.dz)
      c.yaw += wrap(yaw - c.yaw) * (c.fresh ? 1 - Math.exp(-7 * dt) : 1)
      c.fresh = true
      const fx = sin(c.yaw),
        fz = -cos(c.yaw),
        h = (a, b) => g.height(c.p.x + fx * a - fz * b, c.p.z + fz * a + fx * b)
      const f = (h(1.4, -0.8) + h(1.4, 0.8)) / 2,
        b = (h(-1.4, -0.8) + h(-1.4, 0.8)) / 2,
        l = (h(1.4, -0.8) + h(-1.4, -0.8)) / 2,
        r = (h(1.4, 0.8) + h(-1.4, 0.8)) / 2
      c.p.y = (f + b) / 2
      const F = V(fx, (f - b) / 2.8, fz).normalize(),
        R = V(-fz, (r - l) / 1.6, fx)
      R.addScaledVector(F, -R.dot(F)).normalize()
      const U = V().crossVectors(R, F)
      c.car.g.position.copy(c.p)
      c.car.g.quaternion.setFromRotationMatrix(this.m.makeBasis(R, U, F.negate()))
      c.car.g.visible = true
      c.spin += (c.v / 0.365) * dt
      const turn = clamp(wrap(atan2(ahead.dx, -ahead.dz) - c.yaw), -0.5, 0.5)
      for (const w of c.car.wheels) {
        if (!w.i) w.hub.rotation.y = (w.side === 1 ? 0 : Math.PI) - turn
        w.wh.rotation.x = -c.spin * w.side
      }
      c.car.signals(want < c.v - 0.4, false, seconds, c.v)
      c.car.detail(cam.position, cam.projectionMatrix.elements[5] * 540, true)
      Object.assign(c.box, {
        x: c.p.x,
        z: c.p.z,
        c: cos(-c.yaw),
        s: sin(-c.yaw),
        y0: c.p.y - 0.5,
        y1: c.p.y + 1.4,
      })
    }
  }
  boxes(out) {
    for (const c of this.cars) if (c.e) out.push(c.box)
  }
}
