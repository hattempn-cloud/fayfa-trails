import * as T from 'three'
import { hypot, min, max, atan2, wrap, abs, V, C } from '../core.mjs'
// Route guidance over the road graph for places inside the game. It is not
// real navigation: the graph has no turn restrictions or closures.
export class Guide {
  constructor(ground) {
    this.ground = ground
    this.net = ground.net
    this.to = null
    this.route = null
    this.timer = 0
    const n = 22
    const g = (this.geo = new T.BufferGeometry())
    this.p = new Float32Array(n * 6 * 3)
    g.setAttribute('position', new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage))
    const I = []
    for (let i = 0; i < n; i++) {
      const k = i * 6
      I.push(k, k + 1, k + 4, k, k + 4, k + 3, k + 1, k + 2, k + 5, k + 1, k + 5, k + 4)
    }
    g.setIndex(I)
    this.mesh = new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        color: C(0x2fc7ff),
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -30,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 5
    this.n = n
  }
  // `place` has x, z and a name. Its arrival point is the nearest road.
  set(place, from) {
    this.to = place
    this.route = null
    if (!place) {
      this.mesh.visible = false
      return true
    }
    this.end = this.net.snap(place.x, place.z)
    return this.plan(from)
  }
  plan(from) {
    const a = this.net.snap(from.x, from.z)
    if (!a || !this.end) return false
    this.route = this.net.route(a, this.end)
    this.k = 0
    this.astray = 0
    if (!this.route) return false
    const p = this.route.points,
      s = (this.route.s = new Float32Array(p.length))
    for (let i = 1; i < p.length; i++) s[i] = s[i - 1] + hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)
    return true
  }
  // Follow the player's progress and describe the next manoeuvre.
  update(pos, dt, show) {
    this.mesh.visible = false
    if (!this.to) return null
    const straight = hypot(this.to.x - pos.x, this.to.z - pos.z)
    const info = {
      straight,
      left: straight,
      turn: 0,
      turnIn: 0,
      onRoute: false,
      bearing: atan2(this.to.x - pos.x, -(this.to.z - pos.z)),
    }
    const r = this.route
    if (!r || r.points.length < 2) return info
    const p = r.points
    let best = Infinity,
      at = this.k,
      f = 0
    for (let i = max(0, this.k - 6); i < min(p.length - 1, this.k + 60); i++) {
      const dx = p[i + 1].x - p[i].x,
        dz = p[i + 1].z - p[i].z,
        t = max(0, min(1, ((pos.x - p[i].x) * dx + (pos.z - p[i].z) * dz) / (dx * dx + dz * dz || 1)))
      const d = hypot(pos.x - p[i].x - dx * t, pos.z - p[i].z - dz * t)
      if (d < best) {
        best = d
        at = i
        f = t
      }
    }
    this.k = at
    const s = r.s[at] + (r.s[at + 1] - r.s[at]) * f
    const total = r.s[p.length - 1]
    if (best > 32) {
      this.astray += dt
      if (this.astray > 2.5) this.plan(pos)
    } else this.astray = 0
    const spot = (q) => {
      let i = at
      while (i < p.length - 2 && r.s[i + 1] < q) i++
      const t = max(0, min(1, (q - r.s[i]) / (r.s[i + 1] - r.s[i] || 1)))
      const a = p[i],
        b = p[i + 1]
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        dx: b.x - a.x,
        dz: b.z - a.z,
        i,
      }
    }
    info.onRoute = best < 32
    info.left = total - s + hypot(this.to.x - p.at(-1).x, this.to.z - p.at(-1).z)
    const ahead = spot(min(total, s + 26))
    if (info.onRoute && total - s > 12) info.bearing = atan2(ahead.x - pos.x, -(ahead.z - pos.z))
    // Next clear bend within 220 m.
    for (let q = s + 14; q < min(total - 12, s + 220); q += 8) {
      const a = spot(q - 9),
        b = spot(q + 9),
        d = wrap(atan2(b.dx, -b.dz) - atan2(a.dx, -a.dz))
      if (abs(d) > 0.75) {
        info.turn = d
        info.turnIn = q - s
        break
      }
    }
    if (show && info.onRoute && total - s > 14) this.draw(spot, s, total)
    return info
  }
  draw(spot, s, total) {
    const a = this.p,
      g = this.ground
    let o = 0
    for (let i = 0; i < this.n; i++) {
      const q = Math.ceil((s + 9) / 7) * 7 + i * 7
      const c = spot(min(total, q)),
        l = hypot(c.dx, c.dz) || 1,
        fx = c.dx / l,
        fz = c.dz / l,
        w = q > total - 2 ? 0 : 0.62
      // Chevron: two arms with the tip pointing along the route.
      for (const [along, across] of [
        [0, -1],
        [0.62, 0],
        [0, 1],
        [0.5, -1],
        [1.12, 0],
        [0.5, 1],
      ]) {
        const x = c.x + fx * along - fz * across * w,
          z = c.z + fz * along + fx * across * w
        a[o++] = x
        a[o++] = g.height(x, z) + 0.06
        a[o++] = z
      }
    }
    this.geo.attributes.position.needsUpdate = true
    this.mesh.visible = true
  }
}
