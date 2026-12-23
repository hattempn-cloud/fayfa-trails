import * as T from 'three'

// Outlines run counter-clockwise in the x,z plane. The left of each edge
// points into the roof. Mitre its coping inward so the survey line stays put.
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
function inset(ring) {
  const n = ring.length
  const dirs = ring.map(([x, z], i) => {
    const [u, v] = ring[(i + 1) % n]
    const d = Math.hypot(u - x, v - z)
    return [(u - x) / d, (v - z) / d]
  })
  const offsets = dirs.map(([x, z], i) => {
    const [u, v] = dirs[(i + n - 1) % n]
    const k = 1 / Math.max(0.01, 1 + u * x + v * z)
    return [-(v + z) * k, (u + x) * k]
  })
  // Reduce the width on short returns. A very narrow or folded plan gets
  // a flush cap instead of a crossed rim or a ledge beyond the perimeter.
  for (const width of [0.19, 0.095, 0.045]) {
    const inner = ring.map(([x, z], i) => [x + width * offsets[i][0], z + width * offsets[i][1]])
    const valid = inner.every((a, i) => {
      const j = (i + 1) % n, b = inner[j]
      const dx = b[0] - a[0], dz = b[1] - a[1]
      if (dx * dirs[i][0] + dz * dirs[i][1] < 0.025) return false
      for (let k = 0; k < n; k++) {
        const l = (k + 1) % n
        if (k === i || k === j || l === i) continue
        const p = inner[k], q = inner[l]
        if (turn(a, b, p) * turn(a, b, q) <= 0 && turn(p, q, a) * turn(p, q, b) <= 0) return false
      }
      return true
    })
    if (valid) return inner
  }
  return null
}

// All surveyed structures in one spatial cell share a single draw. Each
// panel carries its own tangent coordinates and dimensions in metres.
export class Footprints {
  constructor() {
    this.position = []
    this.normal = []
    this.aPanel = []
    this.aLook = []
    this.aTone = []
    this.index = []
  }
  add(h, under, height, floors, storey, seed, style, tone) {
    const ring = h.outline, n = ring.length
    const rim = inset(ring), roof = rim ?? ring
    const top = h.y + height, deck = top - (rim ? Math.min(0.48, height * 0.105) : 0)
    const base = h.y + Math.min(0.18, height * 0.05)
    const vertical = floors * storey / (deck - base)
    const co = Math.cos(h.yaw), si = Math.sin(h.yaw)
    const vertex = (p, y, normal, panel, part) => {
      this.position.push(p[0], y, p[1])
      this.normal.push(...normal)
      this.aPanel.push(...panel)
      this.aLook.push(seed, floors, style, part)
      this.aTone.push(tone.r, tone.g, tone.b)
      return this.position.length / 3 - 1
    }
    const horizontal = (p, y, part) => {
      const x = p[0] - h.x, z = p[1] - h.z
      return vertex(p, y, [0, 1, 0], [co * x - si * z, si * x + co * z, h.w, h.d], part)
    }
    const wall = (a, b, bottom, part) => {
      const dx = b[0] - a[0], dz = b[1] - a[1]
      const w = Math.hypot(dx, dz), normal = [dz / w, 0, -dx / w]
      const y0 = part ? (bottom - base) * vertical : 0
      const y1 = part ? (top - base) * vertical : top - bottom
      const k = vertex(a, bottom, normal, [0, y0, w, top - bottom], part)
      vertex(a, top, normal, [0, y1, w, top - bottom], part)
      vertex(b, top, normal, [w, y1, w, top - bottom], part)
      vertex(b, bottom, normal, [w, y0, w, top - bottom], part)
      this.index.push(k, k + 1, k + 2, k, k + 2, k + 3)
    }
    let longest = 2.4, front = -1
    for (let i = 0; i < n; i++) {
      const [a, b] = ring[i], [x, z] = ring[(i + 1) % n]
      const length = Math.hypot(x - a, z - b)
      if (length > longest) {
        longest = length
        front = i
      }
    }
    const lip = rim && ring.map((p, i) => [horizontal(p, top, 0), horizontal(rim[i], top, 0)])
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      wall(ring[i], ring[j], under, i === front ? 3 : 1)
      if (!rim) continue
      wall(rim[j], rim[i], deck, 0)
      const [a, b] = lip[i], [d, c] = lip[j]
      this.index.push(a, b, c, a, c, d)
    }
    // Earcut handles concave roofs. In Three's Y-up frame positive x,z
    // winding faces down, so explicitly turn the roof triangles skyward.
    const shape = roof.map(([x, z]) => new T.Vector2(x, z))
    const v = roof.map(p => horizontal(p, deck, 1))
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(shape, [])) {
      if (turn(roof[a], roof[b], roof[c]) > 0) this.index.push(v[a], v[c], v[b])
      else this.index.push(v[a], v[b], v[c])
    }
  }
  finish(parent, material) {
    const g = new T.BufferGeometry()
    const sizes = { position: 3, normal: 3, aPanel: 4, aLook: 4, aTone: 3 }
    for (const [key, size] of Object.entries(sizes))
      g.setAttribute(key, new T.Float32BufferAttribute(this[key], size))
    g.setIndex(this.index)
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, material)
    mesh.name = 'Building footprints'
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
  }
}
