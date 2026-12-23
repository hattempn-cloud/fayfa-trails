// Reads assets/world/fayfa.bin: a small JSON header followed by typed arrays.
const types = { int16: Int16Array, uint8: Uint8Array }
export async function unpackWorld(input) {
  const stream = new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'))
  const raw = await new Response(stream).arrayBuffer()
  const n = new DataView(raw).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)))
  const out = { roads: head.roads, origin: head.origin }
  for (const [key, a] of Object.entries(head)) {
    if (!a.type) continue
    const count = a.shape.reduce((x, y) => x * y, 1)
    const data = new types[a.type](raw, 4 + n + a.at, count)
    if (a.unit) {
      // Heights are horizontal differences in 5 cm units, modulo 16 bits.
      const h = new Float32Array(count),
        [rows, cols] = a.shape
      for (let j = 0, k = 0; j < rows; j++) {
        let v = 0
        for (let i = 0; i < cols; i++, k++) {
          v = (v + data[k]) & 65535
          h[k] = v * a.unit
        }
      }
      out[key] = { h, n: cols, step: a.step, half: a.half }
    } else
      out[key] = {
        data,
        n: a.shape[1],
        rows: a.shape[0],
        step: a.step,
        half: a.half,
      }
  }
  return out
}
