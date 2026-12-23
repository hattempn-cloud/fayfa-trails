// The terrain, plant meshes and audio are embedded in the offline build.
// Decode directly into the destination where the browser supports it.
export function assetBytes(url) {
  const packed = globalThis.fayfaAssets?.bytes(url)
  if (packed) return packed
  const data = url.slice(url.indexOf(',') + 1)
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data)
  const text = atob(data),
    bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return bytes
}
