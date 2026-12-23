import { min, max, clamp, hypot, cos, sin, abs, floor, smooth, mix, TAU, PI, atan2 } from '../core.mjs'
import { HX, HZ, W, H, CELL, SW, SOFT, RISE } from './ground.mjs'
// Drawing of the map sheet: shaded relief, contours, farm benches, woodland
// signs and lettering. It only reads the terrain and the road graph.
const STEP = 4, // metres per pixel of the relief sheet
  NX = (2 * HX) / STEP,
  NZ = (2 * HZ) / STEP
const cubic = (t) => {
  const a = t * t,
    b = a * t
  return [-0.5 * b + a - 0.5 * t, 1.5 * b - 2.5 * a + 1, -1.5 * b + 2 * a + 0.5 * t, 0.5 * b - 0.5 * a]
}
// The measured surface at pixel corners, without yards and road cuttings.
function measured(ground) {
  const { h, n, step, half } = ground.pack.inner,
    w = NX + 1,
    out = new Float32Array(w * (NZ + 1)),
    row = new Float32Array(n),
    at = new Int32Array(w),
    f = new Float32Array(w * 4)
  for (let i = 0; i < w; i++) {
    const u = (i * STEP - HX + half) / step
    at[i] = floor(u) - 1
    f.set(cubic(u - floor(u)), i * 4)
  }
  for (let j = 0, o = 0; j <= NZ; j++) {
    const v = (j * STEP - HZ + half) / step,
      b = cubic(v - floor(v)),
      k = (floor(v) - 1) * n
    for (let i = 0; i < n; i++) row[i] = b[0] * h[k + i] + b[1] * h[k + n + i] + b[2] * h[k + 2 * n + i] + b[3] * h[k + 3 * n + i]
    for (let i = 0, q = 0; i < w; i++, o++, q += 4) {
      const a = at[i]
      out[o] = f[q] * row[a] + f[q + 1] * row[a + 1] + f[q + 2] * row[a + 2] + f[q + 3] * row[a + 3]
    }
  }
  return out
}
// Valley olive, terrace sage, upper meadow, pale summit.
const tints = [
  [700, 128, 146, 96],
  [1000, 157, 172, 116],
  [1300, 191, 197, 143],
  [1550, 221, 214, 170],
  [1780, 240, 230, 200],
]
const ramp = (() => {
  const t = new Uint8Array(1200 * 3)
  for (let i = 0; i < 1200; i++) {
    const y = 650 + i
    let q = 0
    while (q < tints.length - 2 && y > tints[q + 1][0]) q++
    const a = tints[q],
      b = tints[q + 1],
      f = clamp((y - a[0]) / (b[0] - a[0]))
    for (let c = 0; c < 3; c++) t[i * 3 + c] = mix(a[c + 1], b[c + 1], f)
  }
  return t
})()

export class Sheet {
  constructor(ground) {
    this.ground = ground
    this.y = measured(ground)
    this.tiles = new Map()
    this.relief()
  }
  relief() {
    const { y } = this,
      gr = this.ground,
      w = NX + 1,
      c = (this.canvas = document.createElement('canvas'))
    c.width = NX
    c.height = NZ
    const g = c.getContext('2d'),
      im = g.createImageData(NX, NZ),
      px = im.data,
      fine = gr.h,
      per = STEP / CELL
    // Slow masks are read every fourth pixel and blended in between.
    const mw = NX / 4 + 1,
      woods = new Float32Array(mw * (NZ / 4 + 1))
    for (let j = 0, o = 0; j <= NZ / 4; j++) for (let i = 0; i < mw; i++, o++) woods[o] = gr.mask('trees', i * 16 - HX, j * 16 - HZ)
    for (let j = 0, o = 0; j < NZ; j++) {
      const mj = (j >> 2) * mw,
        fv = (j & 3) / 4
      for (let i = 0; i < NX; i++, o += 4) {
        const k = j * w + i,
          q = j * per * W + i * per
        let sx = (y[k + 1] - y[k] + y[k + w + 1] - y[k + w]) * 0.5,
          sz = (y[k + w] - y[k] + y[k + w + 1] - y[k + 1]) * 0.5
        const wide = hypot(sx, sz) / STEP
        // Ribs and gullies of the game's own surface, away from yards and roads.
        const open = (1 - gr.yard[q] / 255) * smooth(9, 18, gr.gap[q])
        if (open > 0) {
          sx += (fine[q + per] - fine[q] - sx) * 0.5 * open
          sz += (fine[q + per * W] - fine[q] - sz) * 0.5 * open
        }
        const l = 1 / Math.sqrt(sx * sx + sz * sz + STEP * STEP)
        // Main light from the north west, a weaker one from the west and a
        // little from the north, so ridges along the light stay readable.
        const nw = max(0, (0.5 * sx + 0.5 * sz + 0.707 * STEP) * l),
          west = max(0, (0.77 * sx + 0.64 * STEP) * l),
          north = max(0, (0.77 * sz + 0.64 * STEP) * l)
        const light = nw * 0.62 + west * 0.22 + north * 0.16
        const mi = mj + (i >> 2),
          fu = (i & 3) / 4,
          wood =
            (woods[mi] * (1 - fu) + woods[mi + 1] * fu) * (1 - fv) + (woods[mi + mw] * (1 - fu) + woods[mi + mw + 1] * fu) * fv
        const t = clamp(floor(y[k]) - 650, 0, 1199) * 3
        const green = clamp((wood - 0.28) * 1.5) * 0.52
        const s = 0.43 + 0.86 * light - 0.05 * min(1, wide)
        // Cool shadows, warm lit faces.
        const cool = clamp(1 - s) * 0.5
        px[o] = mix(ramp[t], 104, green) * s * (1 - cool * 0.2)
        px[o + 1] = mix(ramp[t + 1], 143, green) * s * (1 - cool * 0.06)
        px[o + 2] = mix(ramp[t + 2], 88, green) * s * (1 + cool * 0.34)
        px[o + 3] = 255
      }
    }
    g.putImageData(im, 0, 0)
  }
  // Line segments where a sampled field crosses its levels.
  march(path, nx, nz, x0, z0, step, value, every, skip, note) {
    const level = (a, b, L) => (L - a) / (b - a || 1e-6)
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const a = value(i, j),
          b = value(i + 1, j),
          c = value(i + 1, j + 1),
          d = value(i, j + 1),
          lo = min(a, b, c, d),
          hi = max(a, b, c, d)
        for (let L = Math.ceil(lo / every) * every; L < hi; L += every) {
          if (skip?.(L, i, j)) continue
          const pts = []
          if (a < L !== b < L) pts.push(i + level(a, b, L), j)
          if (b < L !== c < L) pts.push(i + 1, j + level(b, c, L))
          if (c < L !== d < L) pts.push(i + level(d, c, L), j + 1)
          if (d < L !== a < L) pts.push(i, j + level(a, d, L))
          for (let q = 0; q + 3 < pts.length; q += 4) {
            const ax = x0 + pts[q] * step,
              az = z0 + pts[q + 1] * step,
              bx = x0 + pts[q + 2] * step,
              bz = z0 + pts[q + 3] * step
            path.moveTo(ax, az)
            path.lineTo(bx, bz)
            note?.(L, ax, az, bx, bz)
          }
        }
      }
  }
  tile(kind, i, j, make) {
    const key = kind + i + ',' + j
    let t = this.tiles.get(key)
    if (!t) {
      t = make()
      this.tiles.set(key, t)
      // Keep the sheet small on phones.
      if (this.tiles.size > 900) this.tiles.delete(this.tiles.keys().next().value)
    }
    return t
  }
  each(size, view, w, h, visit) {
    const { x, z, k } = view,
      a = w / 2 / k,
      b = h / 2 / k
    for (let j = max(0, floor((z - b + HZ) / size)); j <= min(floor((2 * HZ - 1) / size), floor((z + b + HZ) / size)); j++)
      for (let i = max(0, floor((x - a + HX) / size)); i <= min(floor((2 * HX - 1) / size), floor((x + a + HX) / size)); i++) visit(i, j)
  }
  contour(i, j) {
    const size = 320,
      step = 8,
      per = step / STEP,
      n = size / step,
      w = NX + 1,
      ox = i * n * per,
      oz = j * n * per
    return this.tile('c', i, j, () => {
      const minor = new Path2D(),
        major = new Path2D(),
        x0 = i * size - HX,
        z0 = j * size - HZ
      const nx = min(n, (NX - ox) / per),
        nz = min(n, (NZ - oz) / per)
      const f = (a, b) => this.y[(oz + b * per) * w + ox + a * per]
      let best = 1e9,
        label = null
      this.march(minor, nx, nz, x0, z0, step, f, 20, (L) => L % 100 === 0)
      this.march(major, nx, nz, x0, z0, step, f, 100, null, (L, ax, az, bx, bz) => {
        const d = hypot(ax - x0 - size / 2, az - z0 - size / 2)
        if (d < best && hypot(bx - ax, bz - az) > 3) {
          best = d
          label = { L, x: (ax + bx) / 2, z: (az + bz) / 2, a: atan2(bz - az, bx - ax) }
        }
      })
      return { minor, major, label }
    })
  }
  // The stone faces of the farm benches, at the level where the game builds them.
  benches(i, j) {
    const size = 160,
      step = 4,
      per = step / CELL,
      n = size / step,
      ox = i * n * per,
      oz = j * n * per,
      { h, soft } = this.ground
    return this.tile('t', i, j, () => {
      const lines = new Path2D(),
        trees = new Path2D()
      const masks = (a, b) => (min(H - 1, oz + b * per) >> 1) * SW + (min(W - 1, ox + a * per) >> 1)
      const f = (a, b) => h[min(H - 1, oz + b * per) * W + min(W - 1, ox + a * per)] + (soft[masks(a, b) * 4 + 3] / 255) * 9
      this.march(lines, n, n, i * size - HX, j * size - HZ, step, f, RISE, (L, a, b) => soft[masks(a, b) * 4] < 105)
      // Woodland signs. They show cover, not the position of single trees.
      let seed = i * 7919 + j * 104729 + 17
      const r = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
      for (let q = 0; q < 150; q++) {
        const x = i * size - HX + r() * size,
          z = j * size - HZ + r() * size,
          s = 1.5 + r() * 1.5,
          p = r()
        if (abs(x) > HX - 6 || abs(z) > HZ - 6) continue
        const k = Math.round((z + HZ) / CELL) * W + Math.round((x + HX) / CELL)
        if (this.ground.gap[k] < 4 || this.ground.yard[k] || this.ground.mask('trees', x, z) * 1.15 - 0.2 < p) continue
        trees.moveTo(x + s, z)
        trees.arc(x, z, s, 0, TAU)
      }
      return { lines, trees }
    })
  }
  draw(g, view, w, h) {
    const { k } = view
    g.imageSmoothingEnabled = true
    g.imageSmoothingQuality = 'high'
    g.drawImage(this.canvas, -HX, -HZ, 2 * HX, 2 * HZ)
    if (k > 1.15) {
      const a = clamp((k - 1.15) * 1.6)
      g.lineWidth = max(0.28, 0.75 / k)
      g.strokeStyle = `rgba(104,82,52,${0.34 * a})`
      const seen = []
      this.each(160, view, w, h, (i, j) => seen.push(this.benches(i, j)))
      for (const t of seen) g.stroke(t.lines)
      g.fillStyle = `rgba(38,62,30,${0.3 * a})`
      g.save()
      g.translate(0.55, 0.7)
      for (const t of seen) g.fill(t.trees)
      g.restore()
      g.fillStyle = `rgba(96,140,74,${0.85 * a})`
      for (const t of seen) g.fill(t.trees)
    }
    g.lineCap = 'butt'
    this.each(320, view, w, h, (i, j) => {
      const t = this.contour(i, j)
      if (k > 0.42) {
        g.strokeStyle = 'rgba(122,84,46,.3)'
        g.lineWidth = 0.8 / k
        g.stroke(t.minor)
      }
      g.strokeStyle = 'rgba(110,70,34,.46)'
      g.lineWidth = (k > 0.42 ? 1.5 : 0.85) / k
      g.stroke(t.major)
    })
    g.lineCap = 'round'
  }
  // Heights on every hundredth metre line, in screen pixels.
  heights(g, view, w, h, taken) {
    if (view.k < 0.42) return
    g.save()
    g.direction = 'ltr'
    g.font = '600 11px Outfit, sans-serif'
    g.lineJoin = 'round'
    this.each(320, view, w, h, (i, j) => {
      const q = this.contour(i, j).label
      if (!q || (view.k < 0.8 && (i + j) % 2)) return
      const x = (q.x - view.x) * view.k + w / 2,
        y = (q.z - view.z) * view.k + h / 2
      if (x < 20 || y < 20 || x > w - 20 || y > h - 20 || !clear(taken, x, y, 34, 18)) return
      taken.push({ x, y, w: 34 })
      g.save()
      g.translate(x, y)
      g.rotate(upright(q.a))
      halo(g, String(q.L), 0, 0, '#7a4f27', 'rgba(236,228,200,.9)', 3)
      g.restore()
    })
    g.restore()
  }
}
const clear = (taken, x, y, w, h = 22) => !taken.some((t) => abs(t.x - x) < (t.w + w) / 2 && abs(t.y - y) < h)
const upright = (a) => (a > PI / 2 ? a - PI : a <= -PI / 2 ? a + PI : a)
export function halo(g, text, x, y, color, around = 'rgba(255,252,240,.94)', width = 4) {
  g.lineJoin = 'round'
  g.lineWidth = width
  g.strokeStyle = around
  g.strokeText(text, x, y)
  g.fillStyle = color
  g.fillText(text, x, y)
}
// Names of the few roads that carry one, set along a straight stretch.
export function roadNames(g, net, view, w, h, taken) {
  const { k } = view
  if (k < 0.24) return
  const said = []
  g.save()
  g.direction = 'rtl'
  g.font = `600 ${k > 1 ? 14 : 12.5}px Cairo, sans-serif`
  for (const e of net.edges) {
    const name = e.name && net.names?.[e.name]
    const text = typeof name === 'string' ? name : typeof e.name === 'string' ? e.name : ''
    if (!text) continue
    const need = g.measureText(text).width + 16
    let best = null
    for (let a = e.from; a < e.to; a++) {
      // The longest run from here that stays within three pixels of a chord.
      let b = a + 1
      while (b < e.to && hypot(net.x[b] - net.x[a], net.z[b] - net.z[a]) * k < need) b++
      const dx = net.x[b] - net.x[a],
        dz = net.z[b] - net.z[a],
        L = hypot(dx, dz)
      if (L * k < need) break
      let off = 0
      for (let i = a + 1; i < b; i++) off = max(off, (abs((net.x[i] - net.x[a]) * dz - (net.z[i] - net.z[a]) * dx) / L) * k)
      const x = ((net.x[a] + net.x[b]) / 2 - view.x) * k + w / 2,
        y = ((net.z[a] + net.z[b]) / 2 - view.z) * k + h / 2
      if (off > 7 || x < need / 2 || y < 24 || x > w - need / 2 || y > h - 24) continue
      const score = off + hypot(x - w / 2, y - h / 2) * 0.008
      if (!best || score < best.score) best = { x, y, a: atan2(dz, dx), score }
    }
    if (!best) continue
    const box = max(abs(cos(best.a)) * need, 30),
      tall = max(20, abs(sin(best.a)) * need * 0.7)
    if (said.some((s) => s.text === text && hypot(s.x - best.x, s.y - best.y) < 420) || !clear(taken, best.x, best.y, box, tall)) continue
    said.push({ text, x: best.x, y: best.y })
    taken.push({ x: best.x, y: best.y, w: box })
    g.save()
    g.translate(best.x, best.y)
    g.rotate(upright(best.a))
    halo(g, text, 0, 0.5, '#4a3524', 'rgba(255,246,214,.95)', 4)
    g.restore()
  }
  g.restore()
}
// Landmark signs. Villages keep a plain ring; the other places get a pin.
const signs = {
  market: ['#b4502a', (g) => {
    g.beginPath()
    g.moveTo(-6, -1)
    g.lineTo(-5, -5)
    g.lineTo(5, -5)
    g.lineTo(6, -1)
    for (let i = 0; i < 4; i++) g.arc(4.5 - i * 3, -1, 1.5, 0, PI)
    g.closePath()
    g.fill()
    g.fillRect(-4.8, 1.5, 1.5, 4)
    g.fillRect(3.3, 1.5, 1.5, 4)
    g.fillRect(-4.8, 4.2, 9.6, 1.4)
  }],
  coffee: ['#6b4226', (g) => {
    g.rotate(0.55)
    g.beginPath()
    g.ellipse(0, 0, 4.2, 6.1, 0, 0, TAU)
    g.fill()
    g.strokeStyle = '#6b4226'
    g.lineWidth = 1.5
    g.beginPath()
    g.moveTo(0.4, -5.8)
    g.bezierCurveTo(-2.6, -2, 2.8, 1.8, -0.4, 5.8)
    g.stroke()
  }],
  view: ['#1f6f8b', (g) => {
    g.beginPath()
    g.moveTo(-6.6, 0)
    g.quadraticCurveTo(0, -7, 6.6, 0)
    g.quadraticCurveTo(0, 7, -6.6, 0)
    g.fill()
    g.beginPath()
    g.arc(0, 0, 2.2, 0, TAU)
    g.fillStyle = '#1f6f8b'
    g.fill()
  }],
  park: ['#3b7a3e', (g) => {
    for (const [x, y, r] of [[0, -3.4, 3.2], [-3, 0, 2.8], [3, 0, 2.8]]) {
      g.beginPath()
      g.arc(x, y, r, 0, TAU)
      g.fill()
    }
    g.fillRect(-0.9, 0, 1.8, 6)
  }],
  peak: ['#5d4a78', (g) => {
    g.beginPath()
    g.moveTo(-6.4, 4.6)
    g.lineTo(-0.8, -5.4)
    g.lineTo(1.8, -0.8)
    g.lineTo(3, -2.6)
    g.lineTo(6.6, 4.6)
    g.closePath()
    g.fill()
  }],
}
const kinds = { market: 'market', coffee: 'coffee', bardan: 'view', khatm: 'view', dafra: 'park', peak: 'peak' }
export function mark(g, p, x, y, on) {
  const sign = signs[kinds[p.id]]
  g.save()
  g.translate(x, y)
  if (!sign) {
    g.beginPath()
    g.arc(0, 0, on ? 8 : 5.5, 0, TAU)
    g.fillStyle = on ? '#ff5a1f' : p.trust === 'approx' ? '#fff3c4' : '#ffffff'
    g.strokeStyle = '#4a2208'
    g.lineWidth = 2.6
    if (p.trust === 'approx') g.setLineDash([3, 2.4])
    g.fill()
    g.stroke()
    g.restore()
    return 13
  }
  const s = on ? 1.3 : 1.08
  g.scale(s, s)
  g.beginPath()
  g.ellipse(0, 0.6, 5, 1.8, 0, 0, TAU)
  g.fillStyle = 'rgba(30,22,12,.32)'
  g.fill()
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(-3, -7, -11, -10.5, -11, -19)
  g.arc(0, -19, 11, PI, 0)
  g.bezierCurveTo(11, -10.5, 3, -7, 0, 0)
  g.closePath()
  g.fillStyle = on ? '#ff5a1f' : sign[0]
  g.strokeStyle = '#fffaf0'
  g.lineWidth = 2
  g.stroke()
  g.fill()
  g.translate(0, -19)
  g.fillStyle = '#fffaf0'
  sign[1](g)
  g.restore()
  return 33 * s
}
// Scale bar and north mark on paper plates.
export function furniture(g, k, h, ar) {
  const target = 110 / k,
    unit = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].reduce((a, b) => (b <= target ? b : a), 1),
    len = unit * k
  const plate = (x, y, w, t, r) => {
    g.beginPath()
    g.roundRect(x, y, w, t, r)
    g.fillStyle = 'rgba(255,250,238,.92)'
    g.fill()
    g.lineWidth = 1
    g.strokeStyle = 'rgba(74,52,30,.45)'
    g.stroke()
  }
  g.save()
  plate(10, h - 48, len + 24, 38, 9)
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#fffaf0' : '#3a2a1c'
    g.fillRect(22 + (len * i) / 4, h - 23, len / 4, 5)
  }
  g.strokeStyle = '#3a2a1c'
  g.lineWidth = 1
  g.strokeRect(22, h - 23, len, 5)
  g.fillStyle = '#3a2a1c'
  g.font = '700 13px ' + (ar ? 'Cairo' : 'Outfit') + ', sans-serif'
  g.direction = ar ? 'rtl' : 'ltr'
  g.fillText(unit >= 1000 ? unit / 1000 + (ar ? ' كم' : ' km') : unit + (ar ? ' م' : ' m'), 22 + len / 2, h - 34)
  g.beginPath()
  g.arc(32, 36, 21, 0, TAU)
  g.fillStyle = 'rgba(255,250,238,.92)'
  g.fill()
  g.strokeStyle = 'rgba(74,52,30,.45)'
  g.stroke()
  for (const [e, c] of [[-1, '#c2492a'], [1, '#8f3219']]) {
    g.beginPath()
    g.moveTo(32, 18)
    g.lineTo(32 + e * 6.5, 36)
    g.lineTo(32, 33)
    g.fillStyle = c
    g.fill()
  }
  g.fillStyle = '#3a2a1c'
  g.font = '700 13px ' + (ar ? 'Cairo' : 'Outfit') + ', sans-serif'
  g.fillText(ar ? 'ش' : 'N', 32, 46)
  g.restore()
}
