import { C, cos, sin, hypot, TAU, rng } from '../core.mjs'
import { K } from './kit.mjs'
import { inPoly, plan } from './bazaarPlan.mjs'

// Continue the unfinished timber framing right up to the two sidewalls of
// the access lane. The space between them stays open to pedestrians.
function approach(m, s) {
  if (!m.rimPosts) return
  const ends = [...m.rimPosts.values()].filter((p) => p.used === 1)
  if (ends.length !== 2) return
  const lane = plan.lanes.find((l) => l.pts.some(([x, z]) => inPoly(x, z, s.poly)))
  if (!lane) return
  const [[x, z], [u, v]] = lane.pts, length = hypot(u - x, v - z)
  const side = (p) => ((p.z - z) * (u - x) - (p.x - x) * (v - z)) / length
  for (let i = 0; i < 2; i++) {
    const a = ends[i], b = ends[1 - i], d = side(a)
    const t = (Math.sign(d) * (lane.w / 2 + 0.32) - d) / (side(b) - d)
    if (t <= 0.018 || t >= 0.5) continue
    const start = [a.x, a.z], end = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]
    m.fence(i ? end : start, i ? start : end, s.y)
  }
}

// Unroofed concrete slab. Dust accumulates near the uprights and offcuts
// rather than in the clear central walking surface.
export function unfinished(m, s) {
  approach(m, s)
  const k = m.k, random = rng(40714)
  const cement = C(0x99948b), powder = C(0xc4bdad)
  const boards = [0x7b5b43, 0x674630, 0x956d48, 0x5d4031, 0x7f624a]
  k.frame(s.x, s.y, s.z)
  function dust(x, z, w, d) {
    const point = (u, v, h, tone) =>
      k.v(u, h, v, 0, 1, 0, tone, s.x + u, s.z + v, K.plaster)
    const mid = point(x, z, 0.019, powder)
    const n = 19
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n, r = 0.71 + random() * 0.29
      point(x + cos(a) * w * r, z + sin(a) * d * r, 0.005, cement)
      k.i.push(mid, mid + 1 + (i + 1) % n, mid + 1 + i)
    }
    for (let i = 0; i < 29; i++) {
      const size = 0.012 + random() ** 2 * 0.052
      k.box(x + (random() - 0.5) * w * 1.58, 0.004, z + (random() - 0.5) * d * 1.52,
        size, 0.016 + random() * 0.022, size * 0.62, random() < 0.4 ? 0x787368 : 0xb9b3a8,
        K.plaster, { yaw: random() * TAU })
    }
  }
  dust(-1.9, 7.37, 2.55, 1.24)
  dust(-10.78, -2.16, 1.04, 2.13)
  dust(2.32, -8.65, 1.64, 0.95)
  dust(7.21, 6.97, 1.52, 0.82)

  // Rough boards on two sleepers, on the rear edge away from the approach.
  const x = s.x - 1.95, z = s.z + 7.38, yaw = -0.094
  k.frame(x, s.y, z, yaw)
  m.solids.box(x, z, 1.78, 0.51, yaw, s.y - 0.06, s.y + 0.51)
  for (const end of [-1, 1])
    k.box(end * 0.99, 0, 0, 0.128, 0.108, 0.98, boards[3], K.wood)
  for (let row = 0; row < 7; row++) {
    for (let i = 0; i < (row === 6 ? 2 : 4); i++) {
      const length = 3.32 - row * 0.094 - random() * 0.18
      const u = (random() - 0.5) * 0.24, v = (i - 1.5) * 0.215
      k.box(u, 0.108 + row * 0.057, v, length, 0.056, 0.199,
        boards[(i + row * 2) % 5], K.wood, { yaw: row === 6 ? -0.069 : 0, s: random() * 2 })
    }
  }
  k.frame()
}
