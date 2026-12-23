import { casing, designs } from '../assets/blender/wheels.mjs'
import { assetBytes } from './bytes.mjs'
import { meshGeometry, TAU } from './core.mjs'

// Expand one Blender sector per material. All sectors have the exact same
// axle, so neither the unloaded radius nor the high-speed spoke shader changes.
// Positions are in 1/80000 m and split normals are signed, normalised int16.
function radial([repeat, parts]) {
  const result = new Map()
  for (const [material, encoded] of parts) {
    const data = assetBytes(encoded)
    const src = new DataView(data.buffer, data.byteOffset, data.byteLength)
    const n = src.getUint16(0, true)
    const first = 2 + n * 12
    const count = (data.byteLength - first) / 2
    const p = new Float32Array(3 * n * repeat), normal = new Float32Array(p.length)
    const indices = []
    for (let k = 0; k < repeat; ++k) {
      const angle = k * TAU / repeat, s = Math.sin(angle), c = Math.cos(angle)
      for (let i = 0; i < n; ++i) {
        const j = 3 * (n * k + i), o = 2 + 12 * i
        const y = src.getInt16(o + 2, true), z = src.getInt16(o + 4, true)
        const ny = src.getInt16(o + 8, true), nz = src.getInt16(o + 10, true)
        p[j] = src.getInt16(o, true) / 80000
        p[j + 1] = (y * c + z * s) / 80000
        p[j + 2] = (z * c - y * s) / 80000
        normal[j] = src.getInt16(o + 6, true) / 32767
        normal[j + 1] = (ny * c + nz * s) / 32767
        normal[j + 2] = (nz * c - ny * s) / 32767
      }
      // The last tyre strip closes on the first, without a split in the tread.
      for (let i = 0; i < count; ++i) indices.push((k * n + src.getUint16(first + 2 * i, true)) % (n * repeat))
    }
    const g = meshGeometry(p, indices, null, null, normal)
    g.computeBoundingSphere()
    result.set(material, g)
  }
  return result
}

let tyre
export function wheelDetail(t) {
  tyre ??= radial(casing).get('rubber')
  return { tyre, spokes: radial(designs[t]) }
}
