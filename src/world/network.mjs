import { abs, min, max, hypot, floor, clamp, mix, atan2 } from '../core.mjs'
// The connected OpenStreetMap road graph, draped over the terrain. Every edge
// keeps one row of points about five metres apart. Junctions share a height.
export const shoulder = 2 // metres of level ground kept beside the carriageway
const CELL = 16
// Steepest grade by road class, from trunk road to track.
const steepest = [0.17, 0.2, 0.26, 0.26, 0.28, 0.28, 0.3]

export class Network {
  constructor(src, elevation) {
    this.classes = src.classes
    this.names = src.names
    this.exits = new Set(src.exits)
    this.nodes = Array.from({ length: src.nodes }, () => ({
      x: 0,
      z: 0,
      y: 0,
      links: [],
    }))
    const total = src.edges.reduce((n, e) => n + e[4].length / 2, 0)
    this.x = new Float32Array(total)
    this.z = new Float32Array(total)
    this.y = new Float32Array(total)
    this.s = new Float32Array(total)
    this.edges = []
    let k = 0
    for (const [cls, name, a, b, q] of src.edges) {
      const e = {
        id: this.edges.length,
        cls,
        name,
        a,
        b,
        from: k,
        half: src.width[cls] / 2,
        length: 0,
      }
      for (let i = 0, x = 0, z = 0; i < q.length; i += 2, k++) {
        x += q[i]
        z += q[i + 1]
        this.x[k] = x / 10
        this.z[k] = z / 10
        if (i) e.length += hypot(this.x[k] - this.x[k - 1], this.z[k] - this.z[k - 1])
        this.s[k] = e.length
      }
      e.to = k - 1
      this.edges.push(e)
      for (const [n, at] of [
        [a, e.from],
        [b, e.to],
      ]) {
        const node = this.nodes[n]
        node.x = this.x[at]
        node.z = this.z[at]
        node.links.push({ edge: e.id, end: at === e.from ? 0 : 1 })
      }
    }
    this.total = this.edges.reduce((n, e) => n + e.length, 0)
    this.grade(elevation)
    this.index()
  }
  // Average the 30 m elevation samples along the line of travel, then limit
  // the steepest ramps. The mountain itself is left alone; cut and fill beside
  // the road absorb the difference.
  grade(elevation) {
    const { x, z, y, s, edges, nodes } = this,
      next = new Float32Array(y.length)
    for (let i = 0; i < y.length; i++) y[i] = elevation(x[i], z[i])
    for (const n of nodes) n.y = elevation(n.x, n.z)
    const diffuse = (rounds) => {
      for (let r = 0; r < rounds; r++) {
        for (const e of edges)
          for (let i = e.from + 1; i < e.to; i++) next[i] = y[i] * 0.5 + (y[i - 1] + y[i + 1]) * 0.25
        for (const n of nodes) {
          let sum = 0
          for (const l of n.links) {
            const e = edges[l.edge]
            sum += y[l.end ? max(e.from, e.to - 1) : min(e.to, e.from + 1)]
          }
          n.y = mix(n.y, sum / n.links.length, n.links.length > 1 ? 0.5 : 0.06)
        }
        for (const e of edges) {
          next[e.from] = nodes[e.a].y
          next[e.to] = nodes[e.b].y
        }
        y.set(next)
      }
    }
    diffuse(46)
    for (let r = 0; r < 90; r++) {
      for (const e of edges) {
        const g = steepest[e.cls]
        for (let i = e.from + 1; i <= e.to; i++) {
          const d = y[i] - y[i - 1],
            lim = g * (s[i] - s[i - 1]),
            over = abs(d) - lim
          if (over > 0) {
            y[i] -= Math.sign(d) * over * 0.5
            y[i - 1] += Math.sign(d) * over * 0.5
          }
        }
      }
      for (const n of nodes) {
        let sum = 0
        for (const l of n.links) sum += y[l.end ? edges[l.edge].to : edges[l.edge].from]
        n.y = sum / n.links.length
        for (const l of n.links) y[l.end ? edges[l.edge].to : edges[l.edge].from] = n.y
      }
    }
    diffuse(5)
    const held = this.weld()
    // Welding the junctions can leave short ramps; spread them out again.
    for (let r = 0; r < 240; r++)
      for (const e of edges) {
        const g = steepest[e.cls]
        for (let q = e.from + 1; q <= e.to; q++) {
          // Alternate the direction so that no end is favoured.
          const i = r & 1 ? e.from + e.to + 1 - q : q,
            d = y[i] - y[i - 1],
            over = abs(d) - g * (s[i] - s[i - 1])
          if (over <= 0) continue
          const a = held[i] ? 0 : 1,
            b = held[i - 1] ? 0 : 1
          if (a + b === 0) continue
          y[i] -= (Math.sign(d) * over * a) / (a + b)
          y[i - 1] += (Math.sign(d) * over * b) / (a + b)
        }
      }
  }
  // Side roads take the surface of the main road until they have left it, so
  // the strips meet flush and the junction can be driven without a kerb.
  weld() {
    const { x, y, z, s, edges, nodes } = this,
      held = new Uint8Array(y.length)
    for (const e of edges) held[e.from] = held[e.to] = 1
    for (const n of nodes) {
      if (n.links.length < 2) continue
      const links = n.links
        .map((l) => {
          const e = edges[l.edge],
            i = l.end ? e.to : e.from,
            j = l.end ? max(e.from, e.to - 2) : min(e.to, e.from + 2)
          const dx = x[j] - x[i],
            dz = z[j] - z[i],
            d = hypot(dx, dz) || 1
          return { ...l, e, dx: dx / d, dz: dz / d, grade: (y[j] - y[i]) / d }
        })
        .sort((a, b) => a.e.cls - b.e.cls || b.e.length - a.e.length)
      const main = links[0]
      // The continuation is the link of the best class most nearly opposite.
      let ahead = links[1]
      for (const l of links.slice(1))
        if (
          l.e.cls <= ahead.e.cls &&
          l.dx * main.dx + l.dz * main.dz < ahead.dx * main.dx + ahead.dz * main.dz
        )
          ahead = l
      const through = ahead.dx * main.dx + ahead.dz * main.dz < -0.3
      const grade = through ? (main.grade - ahead.grade) / 2 : main.grade * 0.4
      n.main = main.e.cls
      for (const l of links) {
        const e = l.e,
          flat = l === main || l === ahead ? 3 : main.e.half + 2.5,
          blend = flat + 13
        for (let k = 0; k <= e.to - e.from; k++) {
          const i = l.end ? e.to - k : e.from + k,
            d = l.end ? e.length - s[i] : s[i]
          if (d > blend || d > e.length * 0.6) break
          if (d <= flat) held[i] = 1
          const plane = n.y + grade * clamp((x[i] - n.x) * main.dx + (z[i] - n.z) * main.dz, -12, 12)
          const t = clamp((d - flat) / (blend - flat))
          y[i] = mix(plane, y[i], t * t * (3 - 2 * t))
        }
      }
    }
    return held
  }
  index() {
    const map = (this.cells = new Map())
    for (const e of this.edges)
      for (let i = e.from; i < e.to; i++) {
        const r = e.half + 9
        const x0 = floor((min(this.x[i], this.x[i + 1]) - r) / CELL),
          x1 = floor((max(this.x[i], this.x[i + 1]) + r) / CELL)
        const z0 = floor((min(this.z[i], this.z[i + 1]) - r) / CELL),
          z1 = floor((max(this.z[i], this.z[i + 1]) + r) / CELL)
        for (let a = x0; a <= x1; a++)
          for (let b = z0; b <= z1; b++) {
            const k = a * 4096 + b
            let list = map.get(k)
            if (!list) map.set(k, (list = []))
            list.push(e.id, i)
          }
      }
  }
  // Nearest carriageway: `gap` is negative on the road and positive beside it.
  // Only complete within nine metres of an edge line, which covers the shoulder.
  near(px, pz, out = {}) {
    out.gap = 1e3
    const list = this.cells.get(floor(px / CELL) * 4096 + floor(pz / CELL))
    if (!list) return out
    const { x, z, y, s } = this
    for (let k = 0; k < list.length; k += 2) {
      const e = this.edges[list[k]],
        i = list[k + 1]
      const dx = x[i + 1] - x[i],
        dz = z[i + 1] - z[i],
        l2 = dx * dx + dz * dz || 1e-6
      const t = clamp(((px - x[i]) * dx + (pz - z[i]) * dz) / l2)
      const ox = px - x[i] - dx * t,
        oz = pz - z[i] - dz * t
      const gap = hypot(ox, oz) - e.half
      if (gap < out.gap) {
        const L = Math.sqrt(l2)
        out.gap = gap
        out.edge = e
        out.i = i
        out.t = t
        out.y = mix(y[i], y[i + 1], t)
        out.s = mix(s[i], s[i + 1], t)
        out.grade = (y[i + 1] - y[i]) / L
        out.dx = dx / L
        out.dz = dz / L
        // Signed offset, positive to the right of the digitised direction.
        out.side = (ox * -dz + oz * dx) / L
      }
    }
    return out
  }
  at(e, s) {
    let i = e.from
    while (i < e.to - 1 && this.s[i + 1] < s) i++
    const span = this.s[i + 1] - this.s[i] || 1,
      t = clamp((s - this.s[i]) / span)
    const dx = this.x[i + 1] - this.x[i],
      dz = this.z[i + 1] - this.z[i],
      L = hypot(dx, dz) || 1
    return {
      x: mix(this.x[i], this.x[i + 1], t),
      y: mix(this.y[i], this.y[i + 1], t),
      z: mix(this.z[i], this.z[i + 1], t),
      dx: dx / L,
      dz: dz / L,
      yaw: atan2(dx, -dz),
    }
  }
  // Snap any point to the closest carriageway, however far away it is.
  snap(px, pz, driveable = () => true) {
    let best = Infinity,
      hit = null
    for (const e of this.edges) {
      if (!driveable(e)) continue
      for (let i = e.from; i < e.to; i++) {
        const dx = this.x[i + 1] - this.x[i],
          dz = this.z[i + 1] - this.z[i]
        const t = clamp(((px - this.x[i]) * dx + (pz - this.z[i]) * dz) / (dx * dx + dz * dz || 1e-6))
        const d = (px - this.x[i] - dx * t) ** 2 + (pz - this.z[i] - dz * t) ** 2
        if (d < best) {
          best = d
          hit = { edge: e, s: mix(this.s[i], this.s[i + 1], t) }
        }
      }
    }
    return hit && { ...hit, d: Math.sqrt(best), ...this.at(hit.edge, hit.s) }
  }
  // Shortest route along connected roads, returned as a list of map points.
  route(from, to) {
    const { edges, nodes } = this,
      cost = new Float64Array(nodes.length).fill(Infinity),
      back = new Array(nodes.length),
      open = []
    const speed = [1, 1.05, 1.18, 1.18, 1.3, 1.38, 1.7]
    const push = (n, c, via) => {
      if (c >= cost[n]) return
      cost[n] = c
      back[n] = via
      const f = c + hypot(nodes[n].x - to.x, nodes[n].z - to.z)
      let i = open.length
      open.push([f, n])
      while (i) {
        const p = (i - 1) >> 1
        if (open[p][0] <= f) break
        ;[open[p], open[i]] = [open[i], open[p]]
        i = p
      }
    }
    const pop = () => {
      const top = open[0],
        last = open.pop()
      if (open.length) {
        open[0] = last
        for (let i = 0; ; ) {
          let a = 2 * i + 1
          if (a >= open.length) break
          if (a + 1 < open.length && open[a + 1][0] < open[a][0]) a++
          if (open[a][0] >= last[0]) break
          ;[open[a], open[i]] = [open[i], open[a]]
          i = a
        }
      }
      return top
    }
    const line = (e, a, b) => {
      const p = [],
        lo = min(a, b),
        hi = max(a, b)
      p.push(this.at(e, lo))
      for (let i = e.from; i <= e.to; i++)
        if (this.s[i] > lo + 0.5 && this.s[i] < hi - 0.5) p.push({ x: this.x[i], y: this.y[i], z: this.z[i] })
      p.push(this.at(e, hi))
      return a <= b ? p : p.reverse()
    }
    if (from.edge === to.edge) {
      const pts = line(from.edge, from.s, to.s)
      return { points: pts, length: abs(from.s - to.s) }
    }
    const k0 = speed[from.edge.cls]
    push(from.edge.a, from.s * k0, null)
    push(from.edge.b, (from.edge.length - from.s) * k0, null)
    const k1 = speed[to.edge.cls]
    let bestEnd = Infinity,
      goal = -1
    while (open.length) {
      const [f, n] = pop()
      if (f >= bestEnd) break
      const c = cost[n]
      for (const end of [0, 1]) {
        if ((end ? to.edge.b : to.edge.a) !== n) continue
        const t = c + (end ? to.edge.length - to.s : to.s) * k1
        if (t < bestEnd) {
          bestEnd = t
          goal = end
        }
      }
      for (const l of nodes[n].links) {
        const e = edges[l.edge]
        push(l.end ? e.a : e.b, c + e.length * speed[e.cls], {
          edge: e,
          end: l.end,
          n,
        })
      }
    }
    if (goal < 0) return null
    const parts = [line(to.edge, goal ? to.edge.length : 0, to.s)]
    let n = goal ? to.edge.b : to.edge.a
    while (back[n]) {
      const { edge, end, n: prev } = back[n]
      parts.push(line(edge, end ? edge.length : 0, end ? 0 : edge.length))
      n = prev
    }
    parts.push(line(from.edge, from.s, n === from.edge.a ? 0 : from.edge.length))
    const points = []
    for (const part of parts.reverse())
      for (const p of part) {
        const q = points.at(-1)
        if (!q || hypot(p.x - q.x, p.z - q.z) > 0.4) points.push(p)
      }
    let length = 0
    for (let i = 1; i < points.length; i++)
      length += hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z)
    return { points, length }
  }
}
