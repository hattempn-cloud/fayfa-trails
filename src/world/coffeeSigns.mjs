import { texture, atan2, cos, sin, hypot, min, max, abs, clamp, TAU } from '../core.mjs'
import { Kit, K, kitMaterial } from './kit.mjs'

// Cultivation notes based on UNESCO's account of Khawlani coffee, file 01863.
// https://ich.unesco.org/en/decisions/17.COM/7.B.24
const boards = [
  ['ممشى البن الخولاني', ['Khawlani Coffee Walk']],
  ['مدرّجات الجبل', ['المدرّجات تحفظ التربة والماء', 'حول أشجار البن.'],
    ['Terraces hold soil and water', 'around the coffee trees.']],
  ['قطاف البن', ['يقطف المزارعون الثمار بأيديهم', 'ثم ينشرونها لتجف.'],
    ['Farmers pick the cherries by hand', 'and spread them out to dry.']],
]

// A small botanical illustration shared by the three printed panels.
function twig(g, dark) {
  g.save()
  g.translate(174, 220)
  g.lineCap = 'round'
  g.strokeStyle = dark ? '#ebc389' : '#79412c'
  g.lineWidth = 9
  g.beginPath()
  g.moveTo(-54, 141)
  g.bezierCurveTo(10, 64, -26, 21, 46, -117)
  g.stroke()
  for (const [x, y, angle, size] of [
    [-29, 97, 3.88, 98], [-16, 69, -.15, 125], [-4, 13, 3.7, 125],
    [15, -42, -.42, 111], [32, -85, 3.86, 103],
  ]) {
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    g.scale(size / 105, size / 105)
    g.fillStyle = dark ? '#99b96c' : '#29634b'
    g.beginPath()
    g.moveTo(0, 0)
    g.bezierCurveTo(19, -35, 59, -28, 105, -8)
    g.bezierCurveTo(64, 32, 28, 35, 0, 0)
    g.fill()
    g.strokeStyle = dark ? '#e5df9c' : '#a4c58b'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(3, 0)
    g.quadraticCurveTo(49, 4, 97, -8)
    for (let i = 21; i < 74; i += 17)
      for (const sign of [-1, 1]) {
        g.moveTo(i, 1 - i * .044)
        g.lineTo(i + 11, sign * (19 - .094 * i) - 2)
      }
    g.stroke()
    g.restore()
  }
  for (const [x, y] of [[-15, 34], [23, 39], [6, 10], [36, 6], [-8, -72], [20, -65]]) {
    g.beginPath()
    g.ellipse(x, y, 16, 19, .37, 0, TAU)
    g.fillStyle = '#d73c2d'
    g.fill()
    g.strokeStyle = '#8d211e'
    g.lineWidth = 2.8
    g.stroke()
    g.beginPath()
    g.ellipse(x - 6, y - 7, 4, 6, .51, 0, TAU)
    g.fillStyle = '#ffad76'
    g.fill()
  }
  g.restore()
}

function panels() {
  if (typeof document === 'undefined') return null
  const sheet = texture(1024, 448 * boards.length, g => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    boards.forEach(([name, line, translation], i) => {
      g.save()
      g.translate(0, i * 448)
      g.fillStyle = i ? '#f2e1bf' : '#12392e'
      g.fillRect(0, 0, 1024, 448)
      g.strokeStyle = i ? '#93602d' : '#d6ad64'
      g.lineWidth = 6
      g.strokeRect(19, 19, 986, 410)
      g.lineWidth = 2
      g.strokeRect(30, 30, 964, 388)
      twig(g, !i)
      g.direction = 'rtl'
      if (!i) {
        g.fillStyle = '#e5be7b'
        g.font = '700 49px Cairo,sans-serif'
        g.fillText('مزرعة فيفاء لإنتاج البن', 644, 96, 636)
      }
      g.fillStyle = i ? '#164333' : '#fff2ce'
      g.font = '850 ' + (i ? 68 : 97) + 'px Cairo,sans-serif'
      g.fillText(name, 644, i ? 91 : 202, 646)
      if (i) {
        g.font = '650 43px Cairo,sans-serif'
        line.forEach((text, j) => g.fillText(text, 644, 176 + j * 58, 653))
      }
      g.fillStyle = i ? '#874426' : '#e5be7b'
      g.fillRect(482, i ? 277 : 278, 324, 4)
      g.direction = 'ltr'
      g.font = '650 ' + (i ? 31 : 50) + 'px Outfit,sans-serif'
      ;(translation || line).forEach((text, j) => g.fillText(text, 644, (i ? 322 : 342) + j * 42, 649))
      g.restore()
    })
  })
  sheet.flipY = false
  return sheet
}

// Check the entire face, including the outside ends of the stone plinths,
// against other bends, buildings, road margins and any installed railings.
function findSite(ground, path, solids, target, radius) {
  const hit = {}
  let best, cost = Infinity
  for (let i = 1; i < path.length - 1; i++) {
    const shift = abs(i - target * (path.length - 1))
    if (shift > .15 * path.length || shift > cost) continue
    const p = path[i], a = path[i - 1], b = path[i + 1]
    const L = hypot(b.x - a.x, b.z - a.z)
    if (L < .01) continue
    const dx = (b.x - a.x) / L, dz = (b.z - a.z) / L
    for (const side of [-1, 1]) {
      const nx = -side * dz, nz = side * dx
      const yaw = atan2(-nx - dx * .15, -nz - dz * .15)
      const x = p.x + nx * 1.63, z = p.z + nz * 1.63
      const c = cos(yaw), s = sin(yaw)
      let lo = p.y, hi = p.y, clear = true
      for (let t = -5; t <= 5 && clear; t++) {
        const u = x + radius * c * t / 5, v = z - radius * s * t / 5
        const soil = ground.soil(u, v)
        lo = min(lo, soil)
        hi = max(hi, soil)
        if (ground.net.near(u, v, hit).gap < .55) clear = false
        solids?.near(u, v, .55, o => {
          if (o.y1 > lo - .4 && o.y0 < hi + 2.6 && solids.gap(o, u, v, hit) < .4) clear = false
        })
        for (let j = 1; j < path.length && clear; j++) {
          const r = path[j - 1], q = path[j], vx = q.x - r.x, vz = q.z - r.z
          const f = clamp(((u - r.x) * vx + (v - r.z) * vz) / (vx * vx + vz * vz || 1))
          if (hypot(u - r.x - f * vx, v - r.z - f * vz) < 1.22) clear = false
        }
      }
      if (!clear || hi - p.y > .96 || p.y - lo > 4.8) continue
      const score = shift + 3 * (hi - lo)
      if (score < cost) {
        cost = score
        best = { x, z, yaw, y: max(p.y, hi - .32), base: lo - .52, i }
      }
    }
  }
  return best
}

export function coffeeSigns(ground, path, group, solids) {
  const k = new Kit(), sites = []
  for (const [row, target] of [.046, .405, .81].entries()) {
    const w = row ? 1.54 : 2.13, h = w * 448 / 1024
    const site = findSite(ground, path, solids, target, w / 2 + .29)
    if (!site) continue
    const { x, y, z, yaw, base } = site
    sites.push({ ...site, row })
    const bottom = row ? 1.04 : 1.13, top = bottom + h
    const wood = 0x794628, cedar = 0xa26c3e, brass = 0xbd8643
    k.frame(x, y, z, yaw)
    for (const side of [-1, 1]) {
      const u = side * (w / 2 + .1)
      k.box(u, base - y, 0, .33, y - base + .38, .34, 0x955f41, K.rubble)
      k.box(u, .38, 0, .37, .08, .38, 0xceb08a, K.plaster)
      k.box(u, .46, 0, .16, top - .25, .16, wood, K.wood)
      for (const level of [.48, bottom, top])
        k.box(u, level, 0, .18, .065, .18, 0x4a3930, K.iron)
      k.box(u, top + .21, 0, .225, .056, .225, cedar, K.wood)
      k.lathe(u, top + .266, 0, [[.092, 0], [.068, .044], [0, .079]], brass, K.iron, 8)
    }
    k.box(0, bottom, -.025, w + .06, h, .115, wood, K.wood)
    k.box(0, bottom - .093, 0, w + .48, .095, .18, cedar, K.wood)
    k.box(0, top, 0, w + .49, .115, .26, wood, K.wood)
    k.box(0, top + .115, 0, w + .57, .046, .363, cedar, K.wood)
    const v0 = (row + .006) / boards.length, v1 = (row + .994) / boards.length
    k.quad([-w/2, bottom, .04], [w/2, bottom, .04], [w/2, top, .04], [-w/2, top, .04],
      0xffffff, K.sign, [[.002, v1], [.998, v1], [.998, v0], [.002, v0]])
    solids?.box(x, z, w / 2 + .28, .19, yaw, base, y + top + .35)
  }
  if (sites.length) {
    const mesh = k.mesh(kitMaterial(panels()))
    mesh.name = 'Khawlani coffee trail signs'
    mesh.userData.sites = sites
    group.add(mesh)
  }
  return sites
}
