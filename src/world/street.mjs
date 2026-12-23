import * as T from 'three'
import { V, C, cos, sin, hypot, atan2, makeCanvas, abs, wrap, min, max } from '../core.mjs'
import { Kit, K, kitMaterial } from './kit.mjs'
import { landmarks, toLocal } from './geo.mjs'
// Road furniture: brown Arabic name boards at the landmarks, chevrons on the
// hairpins and street lamps through the villages. Positions of the boards
// follow the landmarks; lamps and chevrons are generated.
const COLS = 2,
  CW = 512,
  CH = 160
function atlas(names) {
  const rows = Math.ceil(names.length / COLS) + 1
  const h = rows * CH
  const t = new T.CanvasTexture(
    makeCanvas(CW * COLS, h, (g) => {
      g.fillStyle = '#5b2f16'
      g.fillRect(0, 0, CW * COLS, h)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      names.forEach(([ar, en], i) => {
        const x = (i % COLS) * CW,
          y = Math.floor(i / COLS) * CH
        g.fillStyle = '#6b3a1d'
        g.fillRect(x + 3, y + 3, CW - 6, CH - 6)
        g.strokeStyle = '#fff'
        g.lineWidth = 5
        g.strokeRect(x + 11, y + 11, CW - 22, CH - 22)
        g.fillStyle = '#fff'
        g.direction = 'rtl'
        g.font = '700 62px Cairo, sans-serif'
        g.fillText(ar, x + CW / 2, y + 62, CW - 50)
        g.direction = 'ltr'
        g.font = '600 32px Outfit, sans-serif'
        g.fillText(en, x + CW / 2, y + 119, CW - 50)
      })
      const y = (rows - 1) * CH
      g.fillStyle = '#e9b31c'
      g.fillRect(0, y, CW * COLS, CH)
      g.fillStyle = '#121212'
      for (let i = 0; i < 4; i++) {
        const x = i * 128 + 22
        g.beginPath()
        for (const [u, v] of [
          [0, 14],
          [46, 14],
          [92, 80],
          [46, 146],
          [0, 146],
          [46, 80],
        ])
          g.lineTo(x + u, y + v)
        g.fill()
      }
    })
  )
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  t.flipY = false
  return { t, rows }
}
export class Street {
  constructor(ground, solids) {
    this.group = new T.Group()
    this.group.name = 'Street furniture'
    this.lamps = []
    const net = ground.net,
      k = new Kit(),
      { t, rows } = atlas(landmarks.map((l) => [l.ar, l.en]))
    const post = C(0x8d9196),
      back = C(0x7d8084)
    const cell = (i, flip) => {
      const u0 = (i % COLS) / COLS,
        v0 = Math.floor(i / COLS) / rows,
        u1 = u0 + 1 / COLS,
        v1 = v0 + 1 / rows
      return flip
        ? [
            [u1, v1],
            [u0, v1],
            [u0, v0],
            [u1, v0],
          ]
        : [
            [u0, v1],
            [u1, v1],
            [u1, v0],
            [u0, v0],
          ]
    }
    const place = (p, half, side, off = 1.5) => {
      const x = p.x - p.dz * side * (half + off),
        z = p.z + p.dx * side * (half + off)
      return {
        x,
        z,
        y: ground.height(x, z),
        ok: (net.near(x, z, {}).gap ?? 9) > 0.7,
      }
    }
    this.stops = {}
    landmarks.forEach((l, i) => {
      const q = toLocal(l.lat, l.lon),
        s = net.snap(q.x, q.z, (e) => e.cls < 6)
      if (!s) return
      this.stops[l.id] = {
        x: s.x,
        z: s.z,
        yaw: atan2(s.dx, -s.dz),
        edge: s.edge,
        s: s.s,
      }
      if (l.id === 'market') return
      let p = place(s, s.edge.half, 1)
      if (!p.ok) p = place(s, s.edge.half, -1)
      const yaw = atan2(-s.dx, -s.dz)
      k.frame(p.x, p.y, p.z, yaw)
      for (const e of [-1, 1]) {
        k.rod([e * 0.72, -0.6, 0], [e * 0.72, 2.6, 0], 0.045, post, K.iron, 7)
        const c = cos(yaw),
          si = sin(yaw)
        solids.disc(p.x + c * e * 0.72, p.z - si * e * 0.72, 0.07, p.y - 1, p.y + 2.7)
      }
      const w = 1.12,
        h0 = 1.95,
        h1 = 2.65
      // Deep enough to enclose the posts, so that neither crosses the lettering.
      k.box(0, h0, 0, w * 2, h1 - h0, 0.1, back, K.iron, { skip: 'u' })
      k.quad([-w, h0, 0.055], [w, h0, 0.055], [w, h1, 0.055], [-w, h1, 0.055], back, K.sign, cell(i))
      k.quad([w, h0, -0.055], [-w, h0, -0.055], [-w, h1, -0.055], [w, h1, -0.055], back, K.sign, cell(i))
    })
    // Hairpins on the paved roads.
    this.bends = []
    for (const e of net.edges) {
      if (e.cls > 2) continue
      for (let s = 12; s < e.length - 12; s += 6) {
        const a = net.at(e, s - 11),
          b = net.at(e, s + 11),
          d = wrap(atan2(b.dx, -b.dz) - atan2(a.dx, -a.dz))
        if (abs(d) < 1.45) continue
        const m = net.at(e, s),
          side = d > 0 ? -1 : 1
        if (this.bends.some((q) => hypot(q.x - m.x, q.z - m.z) < 30)) continue
        this.bends.push({ x: m.x, z: m.z })
        for (const o of [-7, 0, 7]) {
          const c = net.at(e, max(1, min(e.length - 1, s + o))),
            p = place(c, e.half, side, 1.7)
          if (!p.ok || ground.yard[0] === undefined) continue
          // Face the middle of the bend.
          const yaw = atan2(m.x + (m.x - p.x) - p.x, m.z + (m.z - p.z) - p.z)
          k.frame(p.x, p.y, p.z, yaw)
          k.rod([0, -0.5, 0], [0, 1.55, 0], 0.035, post, K.iron, 6)
          const u = 128 / (CW * COLS),
            v0 = (rows - 1) / rows,
            pts = [
              [-0.3, 0.95, 0.04],
              [0.3, 0.95, 0.04],
              [0.3, 1.65, 0.04],
              [-0.3, 1.65, 0.04],
            ]
          k.box(0, 0.95, 0, 0.6, 0.7, 0.03, back, K.iron, {})
          k.quad(
            ...pts,
            back,
            K.sign,
            side < 0
              ? [
                  [0, 1],
                  [u, 1],
                  [u, v0],
                  [0, v0],
                ]
              : [
                  [u, 1],
                  [0, 1],
                  [0, v0],
                  [u, v0],
                ]
          )
        }
      }
    }
    const material = kitMaterial(t)
    const boards = k.mesh(material)
    this.group.add(boards)
    // Lamp posts where houses are close.
    const near = (x, z) => {
      let n = 0
      for (const h of ground.homes) if (abs(h.x - x) < 55 && abs(h.z - z) < 55) n++
      return n
    }
    const spots = []
    for (const e of net.edges) {
      if (e.cls > 3) continue
      for (let s = 20; s < e.length - 6; s += 38) {
        const p = net.at(e, s)
        if (near(p.x, p.z) < (e.cls ? 4 : 2)) continue
        let q = place(p, e.half, 1, 0.75),
          side = 1
        if (!q.ok) q = place(p, e.half, (side = -1), 0.75)
        if (!q.ok || abs(q.y - p.y) > 0.6) continue
        if (spots.some((o) => hypot(o.x - q.x, o.z - q.z) < 26)) continue
        spots.push({ ...q, yaw: atan2(p.dz * side, -p.dx * side) })
      }
    }
    const one = new Kit()
    one.lathe(
      0,
      -0.4,
      0,
      [
        [0.14, 0],
        [0.14, 0.5],
        [0.075, 0.62],
        [0.05, 6.6],
      ],
      post,
      K.iron,
      8
    )
    one.tube(
      [
        [0, 6, 0, 0.045],
        [0, 6.5, 0.25, 0.042],
        [0, 6.62, 0.9, 0.04],
        [0, 6.6, 1.5, 0.04],
      ],
      post,
      K.iron,
      6
    )
    one.box(0, 6.5, 1.7, 0.24, 0.09, 0.62, back, K.iron, {})
    one.quad(
      [-0.09, 6.495, 1.46],
      [0.09, 6.495, 1.46],
      [0.09, 6.495, 1.95],
      [-0.09, 6.495, 1.95],
      C(1, 0.72, 0.4),
      K.glow
    )
    const geo = one.geometry()
    // Split by square so distant villages are not submitted.
    const cells = new Map()
    for (const s of spots) {
      const key = Math.floor(s.x / 480) + ',' + Math.floor(s.z / 480)
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key).push(s)
    }
    this.cells = []
    const m = new T.Matrix4()
    for (const list of cells.values()) {
      const mesh = new T.InstancedMesh(geo, material, list.length)
      list.forEach((s, i) => {
        const c = cos(s.yaw),
          si = sin(s.yaw)
        mesh.setMatrixAt(i, m.makeRotationY(s.yaw).setPosition(s.x, s.y, s.z))
        this.lamps.push({
          position: V(s.x + si * 1.7, s.y + 6.45, s.z + c * 1.7),
          visible: true,
        })
        solids.disc(s.x, s.z, 0.13, s.y - 1, s.y + 6)
      })
      mesh.castShadow = mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      this.cells.push(mesh)
      this.group.add(mesh)
    }
    this.total = spots.length
  }
  update(eye, reach) {
    for (const m of this.cells) {
      const s = m.boundingSphere
      m.visible = hypot(s.center.x - eye.x, s.center.z - eye.z) < reach + s.radius
    }
  }
}
