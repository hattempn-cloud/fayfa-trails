import { abs, cos, floor, hypot, max, min, PI, sin } from '../core.mjs'
import { A, gatePoint, gateSteps, gateYaw, stairSteps } from './bazaarPlan.mjs'
import { K } from './kit.mjs'

const cedar = 0x81472b, trim = 0x513327, bronze = 0x493729, brass = 0xbf9353
const cream = 0xdccaab, limestone = 0xe9d9bc, slate = 0x595a57

// A rebated timber door in the face of the wall. Both landings end here.
function door(k, w) {
  const h = 2.11, side = w / 2
  k.box(0, 0, .014, w + .08, h + .04, .063, 0x271c16, K.wood)
  k.box(0, .035, .054, w, h - .05, .045, cedar, K.wood)
  for (const e of [-1, 1]) {
    k.box(e * (side + .027), 0, .059, .076, h, .132, trim, K.wood)
    k.box(e * (side - .051), .034, .083, .071, h - .049, .036, 0x663721, K.wood)
  }
  k.box(0, h, .05, w + .207, .123, .158, trim, K.wood)
  k.box(0, h + .119, .044, w + .294, .047, .197, cedar, K.wood)
  for (const y of [.103, .824, 1.969]) {
    k.box(0, y, .088, w - .147, .087, .05, trim, K.wood)
    k.box(.151, y + .026, .121, w - .385, .038, .019, bronze, K.iron)
    for (const u of [.005, side - .102])
      k.rod([u, y + .046, .13], [u, y + .046, .146], .012, brass, K.iron, 6, .008)
  }
  for (const [y, size] of [[.51, .18], [1.48, .247]]) {
    for (const [r, z, color] of [[size, .079, trim], [size * .77, .081, 0xa7653b], [size * .44, .083, trim]])
      k.quad([-r, y, z], [0, y - r, z], [r, y, z], [0, y + r, z], color, K.wood)
  }
  const handle = .17 - side
  k.box(handle, 1.01, .095, .081, .162, .047, bronze, K.iron)
  k.rod([handle, 1.12, .119], [handle, 1.12, .17], .021, brass, K.iron)
  k.tube(Array.from({length: 13}, (_, i) => [
    handle + .056 * sin(i * PI / 6), 1.066 + .056 * cos(i * PI / 6), .157, .01,
  ]), brass, K.iron, 6)
}

export function gateStair(m) {
  const [x0, z0] = gatePoint(0, 0), c = cos(gateYaw), s = sin(gateYaw)
  const k = m.k.frame(x0, A, z0, gateYaw)
  const { from, to, w } = gateSteps, { n, rise } = stairSteps(gateSteps)
  const u = (from[0] - x0) * c - (from[1] - z0) * s
  const front = (from[0] - x0) * s + (from[1] - z0) * c
  const run = hypot(to[0] - from[0], to[1] - from[1])
  const tread = run / n, top = rise * n, end = front - run, back = -11.65
  const solid = (x, z, width, depth, bottom, height) =>
    m.solids.box(...gatePoint(x, z), width / 2, depth / 2, gateYaw, A + bottom, A + bottom + height)

  // Close the narrow strip between the outer court and the first riser.
  k.box(u, -.41, front + .29, w + .19, .448, .64, 0x908e8c, K.flags)
  // One dark stone riser and slightly projecting split slab per step.
  for (let j = 0; j < n; j++) {
    const v = front - (j + .5) * tread, h = rise * (j + 1)
    k.box(u, -.33, v, w, h + .281, tread, 0x464641, K.rubble, {s: j * .31, skip: 'u'})
    k.box(u, h - .05, v + .006, w, .05, tread + .012, j % 3 ? slate : 0x626361, K.flags)
    k.box(u, h - .043, v + tread / 2 + .013, w, .04, .009, 0x898780, K.plaster)
  }
  k.box(u, -.4, (end + back) / 2, w, top + .35, end - back, slate, K.rubble, {skip: 'u'})
  k.box(u, top - .05, (end + back) / 2, w, .05, end - back, 0x777570, K.flags)
  // Sloping stone cheeks separate the steps from the shaded gallery.
  for (const e of [-1, 1]) {
    const x = u + e * (w / 2 + .049)
    for (const f of [-1, 1]) {
      const a = x + f * .049
      k.quad([a, -.4, front], [a, -.4, end], [a, top + .67, end], [a, .67, front], slate, K.rubble)
    }
    k.quad([x-.049, -.4, front], [x+.049, -.4, front],
      [x+.049, .67, front], [x-.049, .67, front], slate, K.rubble)
    k.quad([x-.056, .67, front], [x+.056, .67, front],
      [x+.056, top+.67, end], [x-.056, top+.67, end], 0x87837c, K.plaster)
    k.box(x, -.4, (end + back) / 2, .098, top + 1.07, end - back, slate, K.rubble)
    solid(x, (front + back) / 2, .098, front - back, -.4, top + 1.07)
  }
  // Match the actual tread noses, including when loading on the landing.
  // A collision box per step would catch a walker's knees on the next riser.
  m.ground.patches.push((x, z, y) => {
    const dx = x - from[0], dz = z - from[1]
    if (abs(dx) > 5 || abs(dz) > 5 || abs(c * dx - s * dz) > w / 2) return y
    const t = -(s * dx + c * dz)
    if (t < -.61 || t > front - back) return y
    if (t < -.012) return max(y, A + .038)
    return max(y, A + rise * min(n, 1 + floor((t + .012) / tread)))
  })

  // Stop the landing wall at the return of the plastered row. Under
  // the upper room the fork turns here into the four covered shops.
  const jamb = -4.25, wallWidth = -1.73 - jamb, wallX = jamb + wallWidth / 2
  k.box(wallX, -.45, back - .305, wallWidth, 6.97, .61, cream, K.plaster)
  solid(wallX, back - .305, wallWidth, .61, -.45, 6.97)
  k.box(jamb - .036, -.19, back - .305, .083, .442, .62, slate, K.rubble)
  k.box(jamb - .036, 2.455, back - .305, .113, .225, .62, limestone, K.plaster)
  k.box(-5.31, 2.57, back - .191, 2.25, .123, .403, trim, K.wood)
  // Keep the side door on the near side of the first shop's lantern.
  const doorSide = -6.42, doorAt = -9.77
  k.box(doorSide - .235, -.48, doorAt - .06, .47, 3.52, 1.66, 0x756d63, K.rubble)
  solid(doorSide - .235, doorAt - .06, .47, 1.66, -.48, 3.52)
  // Keep the soffit clear of the stair and the adjoining shop entrance.
  k.box(-5.28, 2.74, -9.92, 4.7, 4.03, 4.10, cream, K.plaster)
  solid(-5.28, -9.92, 4.7, 4.10, 2.74, 4.03)
  k.box(-5.28, 2.68, -9.92, 4.71, .104, 4.12, 0xb29976, K.plaster)
  k.box(-5.28, 6.77, -9.92, 4.81, .117, 4.23, limestone, K.plaster)
  k.box(-2.32, 5.19, -11.31, 1.33, 1.58, 1.31, cream, K.plaster)
  k.box(-2.32, 6.77, -11.31, 1.35, .117, 1.39, limestone, K.plaster)
  k.box(-2.32, 5.145, -11.31, 1.35, .068, 1.32, 0x907e68, K.plaster)
  // A narrow, barred window and exposed rainwater pipe above the opening.
  k.box(-3.84, 4.11, -7.849, .99, 1.28, .084, 0x554934, K.iron)
  k.box(-3.84, 4.185, -7.802, .846, 1.115, .025, 0x37454c, K.iron)
  for (const i of [-1, 0, 1])
    k.box(-3.84 + .216 * i, 4.16, -7.771, .026, 1.174, .036, 0x352f28, K.iron)
  for (const y of [4.44, 5.03])
    k.box(-3.84, y, -7.753, .966, .032, .037, 0x40382e, K.iron)
  k.box(-3.84, 4.055, -7.807, 1.13, .079, .214, limestone, K.plaster)
  k.rod([-3.103, 2.77, -7.802], [-3.103, 6.76, -7.802], .041, 0xa49881, K.iron, 8)
  for (const y of [3.03, 4.73, 6.39])
    k.box(-3.103, y, -7.795, .152, .041, .113, 0x766a5b, K.iron)
  // A single warm hanging light marks the covered turn.
  k.rod([-3.76, 2.44, -9.82], [-3.76, 2.71, -9.82], .021, bronze, K.iron)
  k.lathe(-3.76, 2.39, -9.82, [[.16, 0], [.169, .03], [.061, .106], [.01, .13]], bronze, K.iron)
  k.lathe(-3.76, 2.294, -9.82, [[.005, 0], [.06, .033], [.063, .098]], 0xffd594, K.glow)
  const [lx, lz] = gatePoint(-3.76, -9.82)
  m.lamp(lx, A + 2.318, lz)

  const [tx, tz] = gatePoint(u, back)
  door(k.frame(tx, A + top, tz, gateYaw), .866)
  const [gx, gz] = gatePoint(doorSide, doorAt)
  door(k.frame(gx, A + .016, gz, gateYaw + PI / 2), 1.12)
  k.frame()
}
