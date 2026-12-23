import { C, abs, atan2, clamp, cos, hypot, max, min, mix, sin, smooth } from '../core.mjs'
import { plan } from './bazaarPlan.mjs'
import { K } from './kit.mjs'

// Local +v points out through the gate. The road runs obliquely across
// the opening and drops nearly a metre from one side to the other.
export function gateApron(m) {
  const lane = plan.lanes[0], [a, b] = lane.pts
  const yaw = atan2(a[0] - b[0], a[1] - b[1]), c = cos(yaw), s = sin(yaw)
  const start = 1.5, x0 = a[0] - s * start, z0 = a[1] - c * start
  const ground = m.ground, net = ground.net
  const { edge, i, side } = net.near(x0, z0)
  const half = 4.4, rear = -1.15, sill = 0.22, level = lane.y + 0.026
  const k = m.k.frame(x0, 0, z0, yaw), flags = C(0x999896)

  // Reproduce roadView's miter and lift at the near edge of the asphalt.
  // Include the actual bend vertices so the entire joint meets the road.
  const lift = 0.035 - edge.cls * 0.004 + (edge.id % 4) * 0.0012
  function kerb(j) {
    const p = max(edge.from, j - 1), q = min(edge.to, j + 1)
    const dx = net.x[q] - net.x[p], dz = net.z[q] - net.z[p], len = hypot(dx, dz)
    const ux = net.x[j] - net.x[p], uz = net.z[j] - net.z[p], d = hypot(ux, uz)
    const miter = d > 0.01 ? clamp((ux * dx + uz * dz) / (len * d), 0.72, 1) : 1
    const w = Math.sign(side) * edge.half / (len * miter)
    const x = net.x[j] - dz * w - x0, z = net.z[j] + dx * w - z0
    return { u: c * x - s * z, v: s * x + c * z, y: net.y[j] + lift }
  }
  const road = []
  for (let j = max(edge.from, i - 2); j <= min(edge.to, i + 3); j++) road.push(kerb(j))
  road.sort((p, q) => p.u - q.u)
  const cuts = road.map(p => p.u).filter(u => abs(u) < half)
  for (let j = -11; j <= 11; j++) cuts.push(j * 0.4)
  const laneHalf = lane.w / 2 + 0.2
  cuts.push(-laneHalf)
  const strips = cuts.sort((u, v) => u - v).map(u => {
    const j = road.findIndex(p => p.u >= u), p = road[j - 1], q = road[j]
    const t = (u - p.u) / (q.u - p.u)
    const v = mix(p.v, q.v, t), y = mix(p.y, q.y, t)
    // Stay above the old rectangular lane until its end. The downhill
    // wing can start descending earlier once outside the lane footprint.
    const lead = y >= level ? 1 : smooth(-laneHalf, -half, u)
    const middle = mix(level, y, lead * (start - sill) / (v - sill))
    return [[u, level, rear], [u, level, sill], [u, middle, start], [u, y, v]]
  })
  const skirt = (a, b) => {
    const foot = ([u, y, v]) => [u, y - 1.2, v]
    k.quad(foot(a), foot(b), b, a, 0x817d77, K.rubble)
  }
  // Smooth the crossfall over the small construction strips. The world
  // coordinates keep the stone joints aligned with the adjoining lane.
  const ids = strips.map((strip, j) => strip.map(([u, y, v], row) => {
    const before = strip[max(0, row - 1)], after = strip[min(3, row + 1)]
    const l = strips[max(0, j - 1)][row], r = strips[min(strips.length - 1, j + 1)][row]
    const dv = (after[1] - before[1]) / (after[2] - before[2])
    const du = (r[1] - l[1] - dv * (r[2] - l[2])) / (r[0] - l[0])
    return k.v(u, y, v, -du, 1, -dv, flags, x0 + c * u + s * v, z0 - s * u + c * v, K.flags)
  }))
  for (let j = 1; j < strips.length; j++) {
    const l = strips[j - 1], r = strips[j]
    const left = ids[j - 1], right = ids[j]
    for (let row = 0; row < 3; row++) {
      k.i.push(left[row], left[row + 1], right[row + 1], left[row], right[row + 1], right[row])
      if (j === 1) skirt(l[row], l[row + 1])
      if (j === strips.length - 1) skirt(r[row + 1], r[row])
    }
    skirt(r[0], l[0])
    skirt(l[3], r[3])
  }

  // Sample the same triangles that are drawn. The original lane's round
  // end in pavement() would otherwise leave an invisible step on the road.
  ground.patches.push((x, z, y) => {
    const dx = x - x0, dz = z - z0
    if (abs(dx) > 7 || abs(dz) > 7) return y
    const u = c * dx - s * dz, v = s * dx + c * dz
    if (abs(u) > half || v < rear || v > 5) return y
    if (v < sill) return level
    let j = 1
    while (strips[j][0][0] < u) j++
    const l = strips[j - 1], r = strips[j]
    const t = (u - l[0][0]) / (r[0][0] - l[0][0])
    if (v > mix(l[3][2], r[3][2], t)) {
      if (hypot(u, v - start) >= laneHalf) return y
      return net.near(x, z).y
    }
    const row = v < start ? 1 : 2, a = l[row], b = l[row + 1], d = r[row], e = r[row + 1]
    const h = mix(a[1], e[1], t), delta = v - mix(a[2], e[2], t)
    return h + delta * (delta > 0 ? (b[1] - a[1]) / (b[2] - a[2]) : (e[1] - d[1]) / (e[2] - d[2]))
  })
}
