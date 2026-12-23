import * as T from 'three'
import { C, atan2, cos, sin, hypot, PI, TAU, rng } from '../core.mjs'
import { K } from './kit.mjs'
import { earth } from './shade.mjs'

// One transparent mesh for the entire balustrade. The panes catch more
// sky at grazing angles, but stay almost clear when looking at the valley.
function glazing(m, vertices, uv) {
  if (!m.group) return
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const film = earth('lookoutGlass', {
    vertexHead: 'varying vec2 vPane;\n',
    vertex: 'vPane=uv;',
    head: 'varying vec2 vPane;\n',
    light: `
      vec3 N=normalize(normal*mat3(viewMatrix)), ray=normalize(vW-cameraPosition);
      vec3 reflected=reflect(ray,N);
      float graze=pow(1.-clamp(abs(dot(N,ray)),0.,1.),4.);
      float edge=1.-smoothstep(.001,.004+fwidth(vPane.x),min(vPane.x,1.-vPane.x));
      outgoingLight=mix(outgoingLight,skyTint(vec3(reflected.x,abs(reflected.y),reflected.z)),.42+.42*graze);
      diffuseColor.a=.067+.23*graze+.21*edge;
    `,
  }, { color: 0x819e9c, transparent: true, opacity: .1, depthWrite: false, side: T.DoubleSide })
  film.forceSinglePass = true
  const panes = new T.Mesh(geo, film)
  panes.name = 'Lookout glass'
  m.group.add(panes)
}

// Bark-covered poles with bare, short inward returns. A few still have
// loose tails of cable at the cut ends. Nothing spans the tops of the poles.
function pole(k, u, rand) {
  const height = 2.88 + rand() * .19, r = .053 + rand() * .012
  const dx = (rand() - .5) * .059, dz = (rand() - .5) * .051
  const wood = rand() < .5 ? 0x593e2e : 0x4c372b, arm = .39 + rand() * .16
  k.tube([
    [u, -.04, 0, r * 1.19], [u, .98, 0, r * 1.03],
    [u + dx * .39, 1.94, dz * .7, r], [u + dx, height, dz, r * .92],
    [u + dx, height + .064, dz, .011],
  ], wood, K.bark, 7)
  k.box(u, 0, 0, .174, .057, .17, 0x514d43, K.iron)
  const x = u + dx, h = height - .088
  k.tube([
    [x,h,dz-.017,r], [x,h+.034,arm*.47,r*.92], [x,h+.062,arm,r*.82],
    [x,h+.062,arm+.002,.002],
  ], wood, K.bark, 7)
  if (rand() < .35) {
    const drop = .12 + rand() * .18, sway = (rand() - .45) * .12
    k.tube([
      [x,h+.087,arm-.038,.007], [x+.031,h+.074,arm+.064,.007],
      [x+.047,h+.017,arm+.094,.007], [x+sway,h-drop*.76,arm+.048,.007],
      [x+sway-.07,h-drop,arm+.026,.006],
    ], 0x241f1d, K.iron, 4)
  }
  return height
}

// Follow all six corners of the L, including the inside return. Only the
// east edge is interrupted. Both posts there sit outside the walking lane.
function rim(m, { poly, y }) {
  const [north, shoulder, elbow, east, south, west] = poly
  const mouth = 85.35, half = 1.79
  const vertices = [], uv = [], posts = (m.rimPosts ??= new Map()), rand = rng(9302)
  const span = (a, b) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = hypot(dx, dz)
    const k = m.k.frame(a[0], y, a[1], atan2(-dz, dx))
    const bays = Math.round(length / 2.5), bay = length / bays
    const point = (u, v) => [a[0] + (dx*u - dz*v)/length, a[1] + (dz*u + dx*v)/length]
    for (let j = 0; j <= bays; j++) {
      const [x, z] = point(j * bay, 0)
      const key = x.toFixed(3) + ',' + z.toFixed(3), old = posts.get(key)
      if (old) {
        old.used++
        continue
      }
      posts.set(key, { x, z, used: j === 0 || j === bays ? 1 : 2 })
      const height = pole(k, j * bay, rand)
      m.solids.disc(x, z, .09, y - .1, y + height + .064)
    }
    for (let j = 0; j < bays; j++) {
      const mid = (j + .5) * bay
      k.box(mid, .108, .039, bay, .061, .076, 0x533826, K.plank, {s: j * .16, skip:'u'})
      k.box(mid, .974, .039, bay, .074, .084, 0x664631, K.plank, {s: j * .71, skip:'u'})
      for (const e of [-1, 1]) {
        const l = mid + e * bay / 4 - bay / 4 + .012
        const r = l + bay / 2 - .024
        const [x0,z0] = point(l,.039), [x1,z1] = point(r,.039)
        const p = [x0, y+.164, z0], q = [x1, y+.164, z1]
        const t = [x1, y+.979, z1], v = [x0, y+.979, z0]
        vertices.push(...p,...q,...t,...p,...t,...v)
        uv.push(0,0, 1,0, 1,1, 0,0, 1,1, 0,1)
        // Small metal clips at the seams, above and below the glass.
        for (const h of [.15, .936])
          k.box(l+.064, h, .039, .042, .067, .048, 0x4b4743, K.iron)
      }
    }
    m.solids.wall(...a, ...b, .155, y - 1, y + 1.05)
    // Shuttering still attached to the outer face of the concrete slab.
    // Stop at the opening and keep the entire course below walking level.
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
  glazing(m, vertices, uv)
}

function blockwork(m, y) {
  // Short run of raw blockwork at the end of the side wing. Recessed
  // mortar carries the joints between half-offset courses.
  const x = -56.34, z = 70.41, k = m.k.frame(x, y, z)
  const blocks = [0x85847f, 0x92928e, 0x888884, 0x989892, 0x8b8a85]
  const course = (row, left, count) => {
    const base = row * .196, right = left + count * .39
    k.box((left + right) / 2, base, 0, right-left-.013, .196, .171, 0x605e58, K.plaster)
    let u = left
    for (let i = 0; i < count + row % 2; i++) {
      const w = row % 2 && (i === 0 || i === count) ? .195 : .39
      k.box(u + w / 2, base + .005, 0, w - .009, .186, .203, blocks[(i*3 + row*4) % 5],
        K.plaster, {s:i*.41 + row*.79})
      u += w
    }
  }
  for (let i = 0; i < 12; i++) course(i, -1.56, 8)
  // An exposed slab lip with stub bars, no roof over the terrace.
  k.box(.055, 2.352, .124, 3.74, .196, .606, 0x87847d, K.plaster, {skip:'u'})
  k.box(.055, 2.364, .423, 3.73, .03, .021, 0x69645b, K.plaster)
  for (let i = 13; i < 16; i++) course(i, i === 15 ? -.39 : -.78, i === 15 ? 5 : 6)
  for (const column of [-1.22, 1.28]) {
    const h = column < 0 ? 2.548 : 3.136
    for (const e of [-1,1])
      k.rod([column + .042*e, h-.04, .038], [column + .04*e, h+.34+.043*e, .038],
        .011, 0x685143, K.iron, 5)
  }
  m.solids.box(x, z, 1.56, .106, 0, y-.2, y+3.14)
  m.solids.box(x+.055, z+.124, 1.87, .303, 0, y+2.352, y+2.548)
  // Vary the rake while keeping every plank's foot on the slab and
  // its upper end against the exposed face of the block wall.
  for (let i = 0; i < 5; i++) {
    const h = 1.82 + .131 * ((i * 3) % 5), tilt = .18 + .043 * (i % 3)
    const u = x -.61 + .226*i
    k.frame(u, y, z+.124+h*sin(tilt)).at.multiply(new T.Matrix4().makeRotationX(-tilt))
    k.box(0, 0, 0, i % 2 ? .136 : .187, h, .044, i % 2 ? 0x684733 : 0x8a6445, K.wood, {s:i*.91})
  }
  m.solids.box(x-.16, z+.402, .566, .309, 0, y-.09, y+2.25)
}

// Unroofed concrete slab. Dust accumulates near the uprights and offcuts
// rather than in the clear central walking surface.
export function unfinished(m, s) {
  rim(m, s)
  blockwork(m, s.y)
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
