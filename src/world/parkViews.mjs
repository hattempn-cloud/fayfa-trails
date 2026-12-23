import { texture, cos, sin, min, max, TAU } from '../core.mjs'
import { K, Kit, kitMaterial } from './kit.mjs'
import { parkHeight, parkKind } from './parks.mjs'

const stone = 0x998974, sand = 0xceb592, walnut = 0x59361e, cedar = 0xa16b3c
const iron = 0x293534, bronze = 0xa7783d, glow = 0xffb454, deck = 0.25

// One atlas for the two overlook markers and the smaller coffee stalls.
function signs() {
  if (typeof document === 'undefined') return null
  const sheet = texture(1024, 768, (g) => {
    const names = [
      ['مطل بردان', 'BARDAN  •  FAYFA'],
      ['منتزه الدفرة', 'DAFRA  •  FAYFA'],
      ['قهوة الجبل', 'MOUNTAIN COFFEE'],
    ]
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    names.forEach(([ar, en], i) => {
      const y = i * 256
      g.fillStyle = i === 2 ? '#492818' : '#153d36'
      g.fillRect(0, y, 1024, 256)
      g.strokeStyle = '#d7ab6c'
      g.lineWidth = 5
      g.strokeRect(11, y + 11, 1002, 234)
      for (const x of [140, 884]) {
        g.beginPath()
        g.moveTo(x - 83, y + 163)
        g.lineTo(x - 27, y + 81)
        g.lineTo(x + 25, y + 163)
        g.lineTo(x - 83, y + 163)
        g.moveTo(x + 3, y + 120)
        g.lineTo(x + 35, y + 74)
        g.lineTo(x + 86, y + 163)
        g.lineTo(x + 25, y + 163)
        g.stroke()
      }
      g.fillStyle = '#fff1d3'
      g.direction = 'rtl'
      g.font = '850 123px Cairo,sans-serif'
      g.fillText(ar, 512, y + 97, 585)
      g.direction = 'ltr'
      g.fillStyle = '#ebc791'
      g.font = '650 41px Outfit,sans-serif'
      g.fillText(en, 512, y + 199)
    })
  })
  sheet.flipY = false
  return sheet
}
const uv = (i) => [[0, (i + 1) / 3], [1, (i + 1) / 3], [1, i / 3], [0, i / 3]]

// A saddle membrane, curved inward at each edge, pulled between two high
// and two low corner masts. The sewn panels follow the warp of the canvas.
function sail(k, solid, w, d, height, gate, accent) {
  const a = w - 0.76, b = d - 0.65, high = height - 0.18, low = gate ? 3.57 : 3.03
  const at = (u, v) => [
    u * (a - 0.44 * (1 - v * v)),
    low + (high - low) * (1 + u * v) / 2 - 0.29 * (2 - u * u - v * v),
    v * (b - 0.42 * (1 - u * u)),
  ]
  const segments = gate ? 16 : 10
  for (let i = 0; i < segments; i++) {
    const u = i * 2 / segments - 1, next = (i + 1) * 2 / segments - 1
    for (let j = 0; j < segments; j++) {
      const v = j * 2 / segments - 1, end = (j + 1) * 2 / segments - 1
      const hem = !i || !j || i === segments - 1 || j === segments - 1
      k.quad(at(u, v), at(u, end), at(next, end), at(next, v),
        hem ? accent : i % 3 ? 0xf3e4c6 : 0xe7d1aa, K.cloth,
        [[u, v], [u, end], [next, end], [next, v]])
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [x, y, z] = at(sx, sz)
    k.box(x, deck, z, 0.54, 0.64, 0.54, stone, K.rubble)
    k.box(x, 0.89, z, 0.61, 0.09, 0.61, sand, K.plaster)
    k.rod([x, 0.98, z], [x, y + 0.12, z], 0.125, iron, K.iron, 10, 0.077)
    k.lathe(x, y, z, [[0.115, -0.09], [0.115, 0.13], [0, 0.18]], bronze, K.iron)
    solid(x, z, 0.54, 0.54, deck, y + 0.18)
  }
}

function pergola(k, solid, w, d) {
  const a = w * 0.68, b = d * 0.63
  for (const z of [-b, b]) {
    for (const x of [-a, a]) {
      k.box(x, deck, z, 0.52, 0.68, 0.52, stone, K.rubble)
      k.box(x, 0.93, z, 0.58, 0.09, 0.58, sand, K.plaster)
      k.box(x, 1.02, z, 0.23, 1.97, 0.23, walnut, K.wood)
      k.rod([x, 2.11, z], [x * 0.77, 2.98, z], 0.097, cedar, K.wood, 6)
      solid(x, z, 0.52, 0.52, deck, 3.22)
    }
    k.box(0, 2.98, z, a * 2 + 1.06, 0.26, 0.25, walnut, K.wood, { skip: 'u' })
    k.box(0, 3.02, z + Math.sign(z) * 0.13, a * 2 + 0.92, 0.155, 0.02, sand, K.frieze)
  }
  for (let i = 0; i <= 18; i++) {
    const x = (a + 0.38) * (i / 9 - 1)
    k.box(x, 3.24, 0, 0.19, 0.24, 2 * b + 1.04, i % 3 ? cedar : walnut, K.wood, { skip: 'u' })
  }
}

function coffee(k, solid, d) {
  // Keep the centre aisle clear on the smallest cut into the hillside.
  const depth = min(1, d / 3.6), z = -d + 1.57 * depth
  k.box(0, deck, z, 5.22, 1.04, 2.35 * depth, stone, K.rubble)
  k.box(0, 1.29, z - 0.98 * depth, 5.22, 1.87, 0.39 * depth, walnut, K.wood)
  for (const x of [-2.39, 2.39]) {
    k.box(x, 1.29, z, 0.44, 1.87, 2.35 * depth, 0xc09569, K.mud)
    k.box(x, 1.29, z + 1.18 * depth, 0.19, 1.87, 0.16, cedar, K.wood)
  }
  k.box(0, 1.29, z + 1.16 * depth, 5.49, 0.14, 0.82 * depth, cedar, K.wood, { skip: 'u' })
  const sign = z + 1.13 * depth
  k.box(0, 2.59, sign, 5.12, 0.61, 0.17, walnut, K.wood)
  k.quad([-1.23, 2.61, sign + 0.094], [1.23, 2.61, sign + 0.094],
    [1.23, 3.17, sign + 0.094], [-1.23, 3.17, sign + 0.094], sand, K.sign, uv(2))
  k.box(0, 3.16, z, 5.75, 0.22, 3.04 * depth, cedar, K.wood, { skip: 'u' })
  k.box(0, 3.38, z, 5.94, 0.26, 3.12 * depth, 0xad6542, K.plaster)
  for (let i = 0; i < 6; i++) {
    const x = i * 0.32 - 1.8
    k.lathe(x, 1.43, z + 1.09 * depth, [[0.087, 0], [0.12, 0.19], [0.053, 0.26], [0.045, 0.31], [0, 0.31]],
      i % 2 ? bronze : 0xc88955, K.iron, 8)
  }
  for (const x of [-1.6, 1.6]) k.box(x, 2.43, z + 0.93 * depth, 0.13, 0.17, 0.13, glow, K.glow, { skip: 'u' })
  solid(0, z, 5.22, 2.35 * depth, deck, 3.64)
}

function bench(k, solid, x, z) {
  for (const u of [-0.88, 0.88]) {
    k.box(x + u, deck, z, 0.14, 0.38, 0.5, iron, K.iron)
    k.box(x + u, 0.62, z + 0.24, 0.085, 0.59, 0.07, iron, K.iron)
  }
  for (let i = 0; i < 3; i++) {
    k.box(x, 0.63, z - 0.18 + i * 0.18, 2.26, 0.079, 0.155, cedar, K.wood)
    k.box(x, 0.79 + i * 0.158, z + 0.18, 2.26, 0.128, 0.06, cedar, K.wood)
  }
  solid(x, z, 2.26, 0.51, deck, 1.22)
}

function planter(k, solid, x, z) {
  k.lathe(x, deck, z, [[0.26, 0], [0.39, 0.54], [0.43, 0.56], [0.43, 0.65], [0, 0.65]],
    0xbe6742, K.plaster, 12)
  solid(x, z, 0.8, 0.8, deck, 0.9)
  for (let i = 0; i < 15; i++) {
    const angle = i * TAU / 15, u = cos(angle), v = sin(angle), y = 1.16 + (i % 4) * 0.095
    const r = 0.62 - (i % 4) * 0.085
    k.quad([x, 0.89, z], [x + u * r * 0.5 - v * 0.096, y, z + v * r * 0.5 + u * 0.096],
      [x + u * r, y - 0.09, z + v * r], [x + u * r * 0.5 + v * 0.096, y - 0.018, z + v * r * 0.5 - u * 0.096],
      [0x496736, 0x71914a, 0x345b38][i % 3], K.leaf)
  }
}

function marker(k, solid, id, w, d) {
  const x = -w + 0.38, a = min(3.37, d - 0.41)
  k.box(x, deck, 0, 0.46, 0.92, 2 * a + 0.51, stone, K.rubble)
  k.box(x, 1.17, 0, 0.58, 0.11, 2 * a + 0.64, sand, K.plaster)
  k.box(x, 1.28, 0, 0.26, 1.75, 2 * a, walnut, K.wood)
  k.quad([x - 0.14, 1.33, -a], [x - 0.14, 1.33, a], [x - 0.14, 2.98, a], [x - 0.14, 2.98, -a],
    sand, K.sign, uv(id === 'bardan' ? 0 : 1))
  for (const z of [-a - 0.15, a + 0.15]) {
    k.box(x, 1.28, z, 0.38, 1.95, 0.3, stone, K.rubble)
    k.box(x, 3.23, z, 0.35, 0.115, 0.31, glow, K.glow)
  }
  solid(x, 0, 0.46, 2 * a + 0.51, deck, 3.23)
}

export class ParkViews {
  constructor() {
    this.kits = new Map()
  }
  add(id, h, ground, solids, shadows) {
    if (!this.kits.has(id)) this.kits.set(id, new Kit())
    const k = this.kits.get(id), kind = parkKind(h), height = parkHeight(h)
    const co = cos(h.yaw), si = sin(h.yaw)
    // The road bench and neighbouring pads occasionally rise at the uphill
    // side. Trim the deck inwards rather than change any soil or road heights.
    const w = h.w / 2 - (h.id === 2227 ? 3.1 : 0.45), rear = -h.d / 2 + 0.32
    let edge = h.d / 2 - 0.32, under = -0.6
    for (let i = 0; i <= 24; i++) {
      const x = w * (i / 12 - 1)
      for (let z = rear; z <= edge + 0.1; z += 0.24) {
        const soil = ground.soil(h.x + x * co + z * si, h.z - x * si + z * co) - h.y
        if (soil > 0.165) {
          edge = min(edge, z - 0.24)
          break
        }
        under = min(under, soil - 0.46)
      }
    }
    const d = (edge - rear) / 2, offset = (edge + rear) / 2
    k.frame(h.x + offset * si, h.y, h.z + offset * co, h.yaw)
    const solid = (x, z, width, depth, low, high) => {
      const t = z + offset
      solids?.box(h.x + x * co + t * si, h.z - x * si + t * co, width / 2, depth / 2, h.yaw, h.y + low, h.y + high)
    }
    k.box(0, under, 0, 2 * w, 0.12 - under, 2 * d, stone, K.rubble)
    k.box(0, 0.12, 0, 2 * w, 0.13, 2 * d, 0xcabcaa, K.flags)
    solid(0, 0, 2 * w, 2 * d, under, deck)
    // A continuous valley railing and lantern piers. Leave the uphill edge open.
    const rail = -d + 0.26, span = w - 0.31, bays = Math.ceil(span * 2 / 1.6)
    for (let i = 0; i <= bays; i++) {
      const x = span * (2 * i / bays - 1)
      if (i === 0 || i === bays) {
        k.box(x, deck, rail, 0.44, 1.02, 0.44, stone, K.rubble)
        k.box(x, 1.27, rail, 0.39, 0.13, 0.39, glow, K.glow)
        k.box(x, 1.4, rail, 0.48, 0.06, 0.48, iron, K.iron)
      } else k.box(x, deck, rail, 0.064, 1.07, 0.064, iron, K.iron)
    }
    for (const y of [0.54, 0.81, 1.08]) k.box(0, y, rail, span * 2, 0.029, 0.029, iron, K.iron)
    k.box(0, 1.32, rail, span * 2 - 0.44, 0.08, 0.105, cedar, K.wood)
    solid(0, rail, 2 * span + 0.44, 0.18, deck, 1.4)
    if (kind === 'gate' || kind === 'sail') {
      sail(k, solid, w, d, height, kind === 'gate', id === 'bardan' ? 0xba6a39 : 0x49786e)
      if (kind === 'gate') marker(k, solid, id, w, d)
    }
    if (kind === 'pergola') pergola(k, solid, w, d)
    if (kind === 'kiosk') coffee(k, solid, d)
    if (kind !== 'kiosk') {
      for (const side of [-1, 1]) {
        bench(k, solid, side * w * 0.43, d * 0.16)
        planter(k, solid, side * w * 0.56, -d + 1.03)
      }
    }
    shadows.push({ x: h.x, z: h.z, y: h.y, h: height, r: min(w, d) * (kind === 'deck' ? 0.3 : 0.8) })
  }
  finish(group) {
    const material = kitMaterial(signs())
    for (const [id, k] of this.kits) {
      const mesh = k.mesh(material)
      mesh.name = 'Park ' + id
      group.add(mesh)
    }
  }
}
