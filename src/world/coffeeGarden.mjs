import * as T from 'three'
import { clamp, meshGeometry, rng, TAU } from '../core.mjs'
import { lam } from '../light.mjs'
import { flora } from '../../assets/blender/flora.mjs'

// Use distances along the ground plan rather than sample numbers. Offset
// rows on the inside of a switchback can cross one another or the trail.
export function coffeeGarden(ground, path, group) {
  if (path.length < 2) return 0
  const rand = rng(271083), samples = [], hit = {}
  let length = 0
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i]
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz)
    if (d < .001) continue
    samples.push({ x: a.x, z: a.z, dx, dz, start: length, d, inv: 1 / (d * d) })
    length += d
  }
  if (!samples.length) return 0
  const intersects = (x, z, r) => samples.some(s => {
    const u = x - s.x, v = z - s.z
    if (Math.abs(u) > r + s.d || Math.abs(v) > r + s.d) return false
    const t = clamp((u * s.dx + v * s.dz) * s.inv)
    return (u - t * s.dx) ** 2 + (v - t * s.dz) ** 2 < r * r
  })
  // Include both atlas footprints and estimated buildings. Their oriented
  // boxes are also used by the soil generator when it levels a house site.
  const exclusions = ground.homes
    .filter(h => intersects(h.x, h.z, 12 + Math.hypot(h.w, h.d) / 2))
    .map(h => ({ x: h.x, z: h.z, c: Math.cos(h.yaw), s: Math.sin(h.yaw),
                 hw: h.w / 2 + 2.1, hd: h.d / 2 + 2.1 }))
  // Keep the full width of the trail information boards clear of leaves.
  const signs = group.getObjectByName('Khawlani coffee trail signs')?.userData.sites ?? []
  for (const { x, z, yaw, row } of signs) {
    exclusions.push({ x, z, c: Math.cos(yaw), s: Math.sin(yaw), hw: (row ? 1.06 : 1.36) + 1.12, hd: 1.33 })
  }
  const site = (x, z) => {
    if (!ground.inside(x, z, 2) || ground.net.near(x, z, hit).gap < 2.2) return false
    for (const h of exclusions) {
      const dx = x - h.x, dz = z - h.z
      if (Math.abs(h.c * dx - h.s * dz) < h.hw &&
          Math.abs(h.s * dx + h.c * dz) < h.hd) return false
    }
    return true
  }
  const planted = [], cells = new Map()
  // Start on the path side and work outwards. A little spacing variation
  // and alternating starts break up repetition while keeping legible rows.
  for (let row = 0; row < 4; row++) {
    for (const side of [-1, 1]) {
      let j = 0
      for (let at = .8 + rand() * 1.5; at < length - .5; at += 1.85 + .41 * rand()) {
        while (j + 1 < samples.length && samples[j + 1].start <= at) j++
        const s = samples[j], t = (at - s.start) / s.d
        const a = samples[Math.max(0, j - 2)], b = samples[Math.min(j + 2, samples.length - 1)]
        const dx = b.x + b.dx - a.x, dz = b.z + b.dz - a.z, d = Math.hypot(dx, dz)
        if (d < .25 || rand() < .045 + row * .024) continue
        const offset = 2.32 + 2.04 * row + (rand() - .5) * .24
        const mature = row > 1 && rand() < .09
        const width = mature ? 1.44 : .98 + .35 * rand()
        const height = mature ? 1.77 + .33 * rand() : .96 + .34 * rand()
        // If a row lands on a vertical terrace face, try a small shift
        // onto the flat immediately above or below before leaving a gap.
        for (const shift of [0, .35, -.35]) {
          const off = side * (offset + shift) / d
          const x = s.x + t * s.dx - dz * off, z = s.z + t * s.dz + dx * off
          if (!site(x, z) || intersects(x, z, 1.85)) continue
          if (planted.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (.71 * (p.width + width)) ** 2)) continue
          const y = ground.soil(x, z)
          if (Math.max(...[ground.soil(x - .37, z), ground.soil(x + .37, z),
                           ground.soil(x, z - .37), ground.soil(x, z + .37)]
                          .map(h => Math.abs(h - y))) > .31) continue
          const bush = { x, y: y - .045, z, width, height, yaw: TAU * rand(), light: .84 + .36 * rand() }
          planted.push(bush)
          const key = Math.floor(x / 38) + ',' + Math.floor(z / 38)
          if (!cells.has(key)) cells.set(key, [])
          cells.get(key).push(bush)
          break
        }
      }
    }
  }
  if (!planted.length) return 0
  const { positions, indices, normals, colors } = flora[2]
  // Bring forward the red fruit in the shade of the leaves. Keep the
  // Blender material palette in linear space and share geometry per cell.
  const tint = colors.slice()
  for (let j = 0; j < tint.length; j += 3) {
    if (tint[j] > 3 * tint[j + 1]) {
      tint[j] = Math.min(1, tint[j] * 1.5)
      tint[j + 1] *= 1.12
    }
  }
  const geo = meshGeometry(positions, indices, tint, null, normals)
  const material = lam('herb', { side: T.DoubleSide })
  const matrix = new T.Matrix4(), scale = new T.Vector3(), color = new T.Color()
  for (const bushes of cells.values()) {
    // Frustum culling works per group of terrace rows, including in the
    // shadow pass. No transforms or instance buffers change while walking.
    const batch = new T.InstancedMesh(geo, material, bushes.length)
    batch.name = 'Fayfa coffee'
    batch.castShadow = batch.receiveShadow = true
    bushes.forEach(({ x, y, z, width, height, yaw, light }, i) => {
      matrix.makeRotationY(yaw).scale(scale.set(width, height, width)).setPosition(x, y, z)
      batch.setMatrixAt(i, matrix)
      batch.setColorAt(i, color.setRGB(light * (.93 + rand() * .19), light, light * .91))
    })
    batch.computeBoundingSphere()
    group.add(batch)
  }
  return planted.length
}
