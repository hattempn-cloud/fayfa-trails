import { Coach, steps } from './coach.mjs'
import { texture, PI, TAU, sin, cos, abs, mix, smooth, rng } from './core.mjs'
import { wheelDetail } from './wheelDetail.mjs'
import { sides } from './bodywork.mjs'

export function rotorMap() {
  // A ceramic disc etched with drillings, streaks and radial wear.
  return texture(768, 768, (g, w, h) => {
    let rnd = rng(33712),
      scale = w / 0.489
    g.translate(w / 2, h / 2)
    g.fillStyle = '#757373'
    g.fillRect(-w / 2, -h / 2, w, h)
    for (let j = 0; j < 460; j++) {
      const shade = Math.round(142 + rnd() * 42)
      g.strokeStyle = 'rgb(' + shade + ',' + shade + ',' + (shade - 1) + ')'
      g.lineWidth = 0.8 + rnd() * 0.81
      g.beginPath()
      g.arc(0, 0, (0.104 + j * 0.00026) * scale, 0, TAU)
      g.stroke()
    }
    for (let r of [0.134, 0.135, 0.216, 0.2175, 0.222]) {
      g.strokeStyle = '#686262'
      g.beginPath()
      g.arc(0, 0, r * scale, 0, TAU)
      g.stroke()
    }
    // Heat discolouration and the annular mounting flange on the
    // unworn part of the disc. This is baked once into the rotor map.
    const band = g.createRadialGradient(0, 0, .104*scale, 0, 0, .222*scale)
    band.addColorStop(0, 'rgba(39,34,33,.62)')
    band.addColorStop(.21, 'rgba(57,52,50,.56)')
    band.addColorStop(.26, 'rgba(119,80,42,.28)')
    band.addColorStop(.42, 'rgba(179,134,92,.10)')
    band.addColorStop(.82, 'rgba(119,123,166,.08)')
    band.addColorStop(1, 'rgba(70,64,88,.36)')
    g.fillStyle = band
    g.fillRect(-w / 2, -h / 2, w, h)
    for (let i = 0; i < 28; i++)
      for (let j = 0; j < 4; j++) {
        const r = (0.147 + 0.018 * j + 0.003 * (i % 2)) * scale,
          a = (i * TAU) / 28 + j * 0.057
        let x = r * cos(a),
          y = r * sin(a)
        g.fillStyle = '#eeeeed'
        g.beginPath()
        g.arc(x, y + 1.75, 6.8, 0, TAU)
        g.fill()
        g.fillStyle = '#211e1f'
        g.beginPath()
        g.arc(x, y, 6.75, 0, TAU)
        g.fill()
      }
  })
}
function axisPoint(d, r, a) {
  return [d, r * sin(a), r * cos(a)]
}
function spin(c, m, profile, n = 48, uv = false) {
  c.patch(
    m,
    profile.map(([r, d]) =>
      steps(n, (u) => {
        const p = axisPoint(d, r, TAU * u)
        return uv ? [...p, 0.5 + p[2] / 0.489, 0.5 + p[1] / 0.489] : p
      })
    )
  )
}
export function spokeAt(t, u, g) {
  const r = 0.057 + 0.215 * u
  const shift = [0.094 * u, 0.399 * u, 0.022 * u][t]
  const arc = [0.241 * smooth(0.08, 0.95, u), 0.191 * smooth(0.36, 1, u), 0.078 * u][t]
  const width = [
    mix(0.021, 0.011, u),
    g === 1 ? mix(0.026, 0.015, u) : mix(0.016, 0.006, u),
    mix(0.012, 0.0068, u),
  ][t]
  const d = 0.13 + 0.035 * sin(u * PI * 0.869) + 0.012 * u - (t === 2 ? 0.013 * u : 0)
  return { r, mid: shift + g * arc, w: width / r, d }
}
function caliper(t) {
  const c = new Coach()
  // This carrier is fixed to the steering knuckle, not to the tyre.
  const foot = (a, d, r) => axisPoint(d, r, a)
  const profile = [
    [0.162, 0.054],
    [0.176, 0.094],
    [0.19, 0.104],
    [0.226, 0.103],
    [0.244, 0.09],
    [0.244, -0.02],
    [0.168, -0.017],
  ]
  c.patch(
    'caliper',
    steps(14, (u) =>
      profile.map(([r, x]) => foot(mix(-0.62, 0.62, u), x, r - 0.019 * smooth(0.351, 0.5, abs(u - 0.5))))
    )
  )
  for (let j of sides) {
    c.face(
      'caliper',
      profile.map(([r, x]) => foot(j * 0.62, x, r - 0.019))
    )
    for (let k = 0; k < 2; k++)
      c.rod(
        'black',
        foot(j * (0.446 - 0.139 * k), 0.103, 0.208),
        foot(j * (0.446 - 0.139 * k), 0.111, 0.208),
        0.007,
        0.006,
        6
      )
  }
  c.grid('brakeMark', 5, 1, (u, v) => [...foot((u - 0.5) * 0.569, 0.107, 0.188 + v * 0.033), u, v])
  return c.build()
}
export function runningGear(t) {
  const c = new Coach(),
    blur = new Coach()
  const { tyre, spokes } = wheelDetail(t)
  spin(
    c,
    'black',
    [
      [0.279, -0.148],
      [0.255, -0.133],
      [0.255, 0.122],
      [0.286, 0.156],
    ],
    48
  )
  spin(
    c,
    'alloy',
    [
      [0.273, 0.092],
      [0.256, 0.129],
      [0.257, 0.158],
      [0.267, 0.164],
      [0.274, 0.162],
      [0.28, 0.158],
      [0.286, 0.143],
    ],
    56
  )
  spin(
    c,
    t === 1 ? 'copper' : 'silver',
    [
      [0.267, 0.16],
      [0.267, 0.165],
      [0.273, 0.165],
      [0.278, 0.161],
    ],
    56
  )
  spin(
    c,
    'satin',
    [
      [0.248, 0.121],
      [0.255, 0.14],
      [0.256, 0.16],
      [0.261, 0.161],
    ],
    48
  )
  // The valve rotates with the wheel, midway between each design's arms.
  const valve = PI / [5, 6, 10][t] + [0.094, 0.399, 0.022][t] * 0.93
  const stem = (d, r) => axisPoint(d, r, valve)
  c.rod('silver', stem(0.135, 0.259), stem(0.139, 0.249), 0.009, 0.007, 6)
  c.rod('black', stem(0.139, 0.25), stem(0.144, 0.236), 0.006, 0.004, 8)
  c.rod('alloy', stem(0.144, 0.237), stem(0.147, 0.229), 0.005, 0.005, 8)
  spin(
    c,
    'rotor',
    [
      [0.218, -0.014],
      [0.222, 0.003],
      [0.222, 0.016],
      [0.217, 0.023],
      [0.104, 0.023],
      [0.097, 0.021],
    ],
    48,
    true
  )
  spin(
    c,
    'black',
    [
      [0.126, 0.021],
      [0.117, 0.037],
      [0.085, 0.037],
      [0.077, 0.105],
      [0.064, 0.116],
    ],
    32
  )
  spin(
    c,
    t === 1 ? 'copper' : 'satin',
    [
      [0.069, 0.086],
      [0.082, 0.119],
      [0.071, 0.142],
      [0.042, 0.151],
      [0.031, 0.153],
      [0.001, 0.151],
    ],
    32
  )
  spin(
    c,
    'silver',
    [
      [0.046, 0.144],
      [0.041, 0.156],
      [0.039, 0.155],
    ],
    32
  )
  for (let i = 0; i < 5; i++) {
    let a = (i * TAU) / 5
    c.rod('black', axisPoint(0.141, 0.056, a), axisPoint(0.149, 0.056, a), 0.011, 0.012, 8)
    c.rod('silver', axisPoint(0.148, 0.056, a), axisPoint(0.156, 0.056, a), 0.008, 0.007, 6)
  }
  c.rod(
    t === 1 ? 'black' : t === 2 ? 'alloy' : 'red',
    [0.146, 0, 0],
    [0.168, 0, 0],
    0.035,
    0.029,
    t === 0 ? 6 : 16
  )
  c.rod(t === 2 ? 'silver' : 'black', [0.168, 0, 0], [0.172, 0, 0], 0.022, 0.022, 14)
  c.rod('alloy', [0.172, 0, 0], [0.174, 0, 0], 0.013, 0.011, 10)
  // Rubber and machined spokes come from Blender. Keep the disc on the
  // wheel, and the stationary caliper attached to the steering knuckle.
  const wheel = c.build()
  wheel.set('rubber', tyre)
  spin(
    blur,
    'swept',
    steps(6, (u) => {
      const { r, d } = spokeAt(t, u, 1)
      return [r, d]
    }),
    42
  )
  return { wheel, spokes, caliper: caliper(t), blur: blur.build() }
}
