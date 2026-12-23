import { C, atan2, cos, sin, hypot, PI, TAU, rng } from '../core.mjs'
import { K } from './kit.mjs'

// Follow all six corners of the L, including the inside return. Only the
// east edge is interrupted. Both posts there sit outside the walking lane.
function rim(m, { poly, y }) {
  const [north, shoulder, elbow, east, south, west] = poly
  const mouth = 85.35, half = 1.79
  const span = (a, b) => {
    m.fence(a, b, y)
    // Shuttering still attached to the outer face of the concrete slab.
    // Stop at the opening and keep the entire course below walking level.
    const dx = b[0] - a[0], dz = b[1] - a[1], length = hypot(dx, dz)
    const k = m.k.frame(a[0], y, a[1], atan2(-dz, dx))
    const n = Math.ceil(length / 3.6), width = length / n
    for (let j = 0; j < n; j++) {
      const x = (j + .5) * width
      k.box(x, -.229, -.026, width - .009, .219, .071, j % 3 ? 0x74533b : 0x664b37,
        K.plank, {s: a[0] + j * 1.27})
      for (const end of [-1, 1]) {
        const u = x + end * (width / 2 - .08)
        k.rod([u,-.12,-.055], [u,-.12,-.074], .019, 0x524b43, K.iron, 5)
      }
    }
  }
  span(north, shoulder)
  span(shoulder, elbow)
  span(elbow, east)
  span(east, [east[0], mouth - half])
  span([east[0], mouth + half], south)
  span(south, west)
  span(west, north)
}

// Unroofed concrete slab. Dust accumulates near the uprights and offcuts
// rather than in the clear central walking surface.
export function unfinished(m, s) {
  rim(m, s)
  const k = m.k, random = rng(40714)
  const cement = C(0x99948b), powder = C(0xc4bdad)
  const boards = [0x7b5b43, 0x674630, 0x956d48, 0x5d4031, 0x7f624a]
  k.frame(0, s.y, 0)
  function dust(x, z, w, d) {
    const point = (u, v, h, tone) =>
      k.v(u, h, v, 0, 1, 0, tone, u, v, K.plaster)
    const mid = point(x, z, 0.019, powder)
    const n = 19
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n, r = 0.71 + random() * 0.29
      point(x + cos(a) * w * r, z + sin(a) * d * r, 0.005, cement)
      k.i.push(mid, mid + 1 + (i + 1) % n, mid + 1 + i)
    }
    for (let i = 0; i < 16; i++) {
      const size = 0.012 + random() ** 2 * 0.052
      k.box(x + (random() - 0.5) * w * 1.58, 0.004, z + (random() - 0.5) * d * 1.52,
        size, 0.016 + random() * 0.022, size * 0.62, random() < 0.4 ? 0x787368 : 0xb9b3a8,
        K.plaster, { yaw: random() * TAU })
    }
  }
  dust(-45.78, 94.53, 2.58, 1.13)
  dust(-68.33, 90.75, .81, 1.86)
  dust(-65.34, 70.47, 2.05, .68)
  dust(-55.02, 74.38, 1.11, 2.01)
  dust(-50.93, 81.67, 1.68, .63)
  dust(-59.04, 95.09, 1.72, .70)

  // Two low piles stay against the returns, well off the route across
  // the platform and out of the view down the valley.
  function lumber(x, z, yaw, length, rows) {
    k.frame(x, s.y, z, yaw)
    m.solids.box(x, z, length / 2 + .065, .385, yaw, s.y - .06, s.y + .092 + rows * .054)
    for (const e of [-1, 1])
      k.box(e * length * .31, 0, 0, .118, .092, .724, boards[3], K.plank)
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < (row === rows - 1 ? 2 : 3); i++) {
        const l = length - row * .093 - random() * .15
        k.box((random() - .5) * .13, .092 + row * .054, (i - 1) * .215,
          l, .054, .196, boards[(i + row * 2) % 5], K.plank,
          { yaw: row === rows - 1 ? -.034 : 0, s: random() * 2 })
      }
  }
  lumber(-45.78, 94.53, -.027, 3.42, 3)
  lumber(-55.02, 74.38, PI / 2 + .025, 2.38, 2)
  k.frame()
}
