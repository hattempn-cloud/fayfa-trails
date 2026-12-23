import { cos, sin, PI, min, rng } from '../core.mjs'
import { K } from './kit.mjs'

// Details of the shop fronts, drawn from the owner's night photographs:
// brown sheet-metal doors with raised ironwork, bands of white pebbles, and
// the plastered passage where every door has a hand-laid lime surround.

const iron = 0x1b1a19
export const sheet = [0x755030, 0x68462a, 0x7c5838, 0x6d4b2f]

// Raised bars on one door leaf. `on(d, y, out)` gives a point on its face, d
// metres from the hinge. The three patterns are the ones seen in the market.
export function ironwork(k, on, w, h, pattern, tint) {
  const bar = (a, b, r = 0.0085) => k.rod(on(...a, 0.012), on(...b, 0.012), r, tint, K.enamel, 4)
  const plate = (d, y, a, b) => {
    // A flat square or lozenge standing a little proud of the bars.
    const p = [[0, -b], [a, 0], [0, b], [-a, 0]].map(([u, v]) => on(d + u, y + v, 0.026))
    k.quad(...p, tint, K.enamel)
  }
  const square = (d, y, a) => {
    const p = [[-a, -a], [a, -a], [a, a], [-a, a]].map(([u, v]) => on(d + u, y + v, 0.026))
    k.quad(...p, tint, K.enamel)
  }
  const l = 0.055, r = w - 0.055, mid = w / 2, foot = h * 0.24
  // A plain kick panel under every pattern.
  bar([l, foot], [r, foot], 0.013)
  if (pattern === 0) {
    // Triple bars crossing behind a lozenge, over two panels.
    const middle = foot + (h - foot) * 0.5
    bar([l, middle], [r, middle], 0.013)
    for (const [a, b] of [[foot, middle], [middle, h]]) {
      const c = (a + b) / 2, u = mid - l - 0.01, v = (b - a) / 2 - 0.035
      for (const s of [-1, 1])
        for (const o of [-0.045, 0, 0.045])
          bar([mid - u + max0(o), c - s * (v - max0(-o))], [mid + u - max0(-o), c + s * (v - max0(o))])
      plate(mid, c, 0.075, 0.1)
    }
  } else if (pattern === 1) {
    // Square plates on a grid of paired bars.
    const rows = 3
    for (let i = 0; i < rows; i++) {
      const y = foot + ((i + 0.5) * (h - foot)) / rows
      for (const o of [-0.05, -0.017, 0.017, 0.05]) bar([l, y + o], [r, y + o], 0.006)
      for (const q of [0.29, 0.71]) square(l + (r - l) * q, y, 0.066)
    }
    for (const q of [0.29, 0.71])
      for (const o of [-0.045, -0.015, 0.015, 0.045]) bar([l + (r - l) * q + o, foot + 0.02], [l + (r - l) * q + o, h - 0.02], 0.006)
  } else {
    // Two narrow folds with tall crossed bars, diamonds above and buds below.
    const top = h - 0.27
    bar([l, top], [r, top], 0.013)
    bar([mid, 0.03], [mid, h - 0.02], 0.012)
    const n = 4
    for (let i = 0; i < n; i++) {
      const a = l + ((r - l) * i) / n, b = l + ((r - l) * (i + 1)) / n
      bar([a, top + 0.02], [b, h - 0.02])
      bar([a, h - 0.02], [b, top + 0.02])
    }
    const centre = (foot + top) / 2
    bar([l, centre], [r, centre], 0.013)
    for (const c of [(l + mid) / 2, (mid + r) / 2]) {
      const u = (r - l) / 4 - 0.014
      for (const [a, b] of [[foot, centre], [centre, top]]) {
        for (const s of [-1, 1])
          for (const o of [0, 0.06]) bar([c - u, s > 0 ? a + 0.02 + o : b - 0.02 - o], [c + u, s > 0 ? b - 0.02 : a + 0.02], 0.007)
        plate(c, (a + b) / 2, 0.035, 0.085)
      }
      for (const s of [-1, 0, 1]) plate(c + s * 0.03, foot * 0.55 + (s ? -0.05 : 0.055), 0.017, 0.06)
    }
  }
}
const max0 = (x) => (x > 0 ? x : 0)

// White quartz pebbles bedded in a strip along the top of a wall.
export function pebbles(k, l, r, y, z, h = 0.17) {
  k.box((l + r) / 2, y - 0.012, z - 0.05, r - l, h + 0.024, 0.1, 0x6f675c, K.plaster)
  k.quad([l, y, z + 0.004], [r, y, z + 0.004], [r, y + h, z + 0.004], [l, y + h, z + 0.004], 0xe9e2d4, K.pebble)
}

// A small floodlight let into the foot of a wall. It throws a pool of pale
// light across the paving.
export function footLight(m, k, x, z, at) {
  k.box(x, 0.1, z + 0.006, 0.17, 0.19, 0.016, 0xd8d6cf, K.goods)
  k.rod([x, 0.195, z + 0.012], [x, 0.195, z + 0.022], 0.05, 0xeef3f6, K.glow, 14, 0.044)
  const [u, v] = at(x, z + 0.42)
  m.lamp(u, k.at.elements[13] + 0.62, v)
}

// Lime plaster laid by hand round a doorway, with a rough timber lintel set
// into it. `half` is half the clear width between the two bands.
export function limeSurround(k, x, z, half, h, seed) {
  const r = rng(4400 + seed), white = 0xeee9df, t = 0.02
  const band = 0.125, rise = 0.36
  const wave = () => (r() - 0.5) * 0.045
  for (const e of [-1, 1]) {
    // Both sides are drawn as short, slightly uneven courses.
    let inner = half + wave() * 0.4, outer = half + band + wave()
    const n = 7, top = h + rise - 0.07
    for (let i = 0; i < n; i++) {
      const a = (top * i) / n, b = (top * (i + 1)) / n
      const inner2 = half + wave() * 0.4, outer2 = half + band + wave() + (i === n - 1 ? 0.03 : 0)
      const p = [[x + e * inner, a, z + t], [x + e * outer, a, z + t], [x + e * outer2, b, z + t], [x + e * inner2, b, z + t]]
      k.quad(...(e > 0 ? p : [p[1], p[0], p[3], p[2]]), white, K.plaster)
      k.quad([x + e * outer, a, z], [x + e * outer, a, z + t], [x + e * outer2, b, z + t], [x + e * outer2, b, z], white, K.plaster)
      inner = inner2
      outer = outer2
    }
  }
  // The head rises over the lintel in a soft, uneven line.
  const n = 9, w = half + band + 0.03
  let y = h + rise - 0.02 + wave()
  for (let i = 0; i < n; i++) {
    const a = x - w + (2 * w * i) / n, b = x - w + (2 * w * (i + 1)) / n, y2 = h + rise + wave() + (i === n - 1 ? -0.03 : 0.02)
    k.quad([a, h + 0.015, z + t + 0.002], [b, h + 0.015, z + t + 0.002], [b, y2, z + t + 0.002], [a, y, z + t + 0.002], white, K.plaster)
    k.quad([a, y, z + t], [b, y2, z + t], [b, y2, z], [a, y, z], white, K.plaster)
    y = y2
  }
  k.tube(
    [[x - half * 0.94, h + 0.17, z + 0.02, 0.05], [x - half * 0.4, h + 0.185, z + 0.03, 0.068], [x + half * 0.35, h + 0.17, z + 0.03, 0.062], [x + half * 0.93, h + 0.18, z + 0.02, 0.048]],
    0x4a3629, K.bark, 8
  )
}

// The upper floor of the plastered row leans out over the passage on
// concrete beams, one storey high, with two small barred windows.
export function overhang(m, k, b, h, reach, paint, at) {
  const f = b.d / 2, soffit = h + 0.03, back = 0.8, tall = 2.55, pale = 0xb9a98f
  const depth = b.d - back + reach, z = f + reach - depth / 2
  k.box(0, soffit, z, b.w + 0.03, 0.16, depth, pale, K.plaster, { skip: 'u' })
  for (let i = 0; i <= 2; i++) k.box((i / 2 - 0.5) * (b.w - 0.24), soffit - 0.24, f + reach / 2 - 0.05, 0.22, 0.25, reach + 0.1, pale, K.plaster, { skip: 'u' })
  k.box(0, soffit - 0.3, f + reach - 0.1, b.w + 0.03, 0.32, 0.2, pale, K.plaster, { skip: 'u' })
  k.box(0, soffit + 0.15, z, b.w + 0.03, tall, depth, paint, K.mud, { s: b.seed * 9 })
  k.box(0, soffit + 0.15 + tall, z, b.w + 0.1, 0.14, depth + 0.12, pale, K.plaster)
  for (const e of [-1, 1]) {
    const x = e * b.w * 0.24, y = soffit + 0.95, front = f + reach
    k.box(x, y - 0.1, front + 0.006, 0.92, 1.24, 0.03, 0xe9e3d8, K.plaster)
    k.box(x, y, front + 0.016, 0.68, 1.02, 0.03, 0x1c2126, K.iron)
    for (let i = -2; i <= 2; i++) k.box(x + i * 0.12, y, front + 0.045, 0.016, 1.02, 0.016, iron, K.iron)
    for (const q of [0.3, 0.7]) k.box(x, y + q, front + 0.05, 0.68, 0.016, 0.016, iron, K.iron)
  }
  const [x, zz] = at(0, z)
  m.solids.box(x, zz, b.w / 2, depth / 2, b.yaw, b.y + soffit - 0.02, b.y + soffit + tall + 0.3)
}
