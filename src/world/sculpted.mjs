import * as T from 'three'
import { meshGeometry } from '../core.mjs'
import { verge } from '../../assets/blender/verge.mjs'
// Meshes written by the scripts in blender/. Numbers are base64 little endian
// integers, so the same modules load in the browser and in the Node tests.
export function unpack(text, Kind) {
  const raw = atob(text),
    bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return new Kind(bytes.buffer)
}
export const scaled = (values, k) => Float32Array.from(values, (v) => v * k)
export function plantGeometry(name) {
  const s = verge.find((s) => s.name === name)
  return meshGeometry(
    scaled(unpack(s.positions, Int16Array), s.unit),
    [...unpack(s.indices, Uint16Array)],
    Float32Array.from(unpack(s.colors, Uint8Array), (v) => (v / 255) ** 2),
    null,
    scaled(unpack(s.normals, Int8Array), 1 / 127)
  )
}
export function sculptGeometry(s) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(scaled(unpack(s.positions, Int16Array), s.unit), 3))
  g.setAttribute('uv', new T.BufferAttribute(scaled(unpack(s.uv, Uint16Array), 1 / 16383), 2))
  g.setIndex(new T.BufferAttribute(unpack(s.indices, Uint16Array), 1))
  // Only the shadow pass and the far view use these; the bark is baked.
  g.computeVertexNormals()
  return g
}
