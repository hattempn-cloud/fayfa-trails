// The offline page carries binary packs as base64: a JSON index, then the
// files. Online every picture and sound is a file of its own, because some
// hosts refuse unknown binary files to visitors. Data files travel as text.
const files = new Map(),
  urls = new Map(),
  mime = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' }
export function openPack(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset),
    n = view.getUint32(0, true),
    index = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)))
  let at = 4 + n
  for (const [name, size] of index) {
    files.set(name, bytes.subarray(at, at + size))
    at += size
  }
}
export const registry = {
  // Images become blob addresses; other files stay as a name.
  url(name) {
    let u = urls.get(name)
    if (u) return u
    const b = files.get(name)
    if (!b) throw Error('Missing asset ' + name)
    const type = mime[name.split('.').pop()]
    u = type ? URL.createObjectURL(new Blob([b], { type })) : 'pack:' + name
    urls.set(name, u)
    return u
  },
  bytes: (url) => (url.startsWith('pack:') ? files.get(url.slice(5)).slice() : null),
}
function fromBase64(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text)
  const s = atob(text),
    b = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
  return b
}
export async function getPack(name, size, progress) {
  const inline = document.getElementById('pack-' + name)
  if (inline) {
    const b = fromBase64(inline.textContent.trim())
    inline.remove()
    progress(size)
    openPack(b)
    return
  }
  const queue = [...PACK_FILES[name]]
  let got = 0
  const work = async () => {
    for (let next; (next = queue.shift()); ) {
      const b = await getFile(...next)
      files.set(next[0], b)
      progress((got += b.length))
    }
  }
  await Promise.all(Array.from({ length: 8 }, work))
}
// A phone connection may drop one of many files, so each gets three tries.
async function getFile(name, size, tries = 3) {
  try {
    const data = name.endsWith('.bin'),
      r = await fetch(data ? name.replace(/bin$/, 'json') : name)
    if (!r.ok) throw Error(name + ' ' + r.status)
    const b = data ? fromBase64(await r.json()) : new Uint8Array(await r.arrayBuffer())
    if (b.length !== size) throw Error(name + ' incomplete')
    return b
  } catch (e) {
    if (tries < 2) throw e
    await new Promise((ok) => setTimeout(ok, 400))
    return getFile(name, size, tries - 1)
  }
}
// Code runs from its own file, or from an inert tag in the offline page.
export function runScript(name) {
  return new Promise((ok, fail) => {
    const s = document.createElement('script'),
      inline = document.getElementById('code-' + name)
    if (inline) {
      s.textContent = inline.textContent
      document.head.append(s)
      ok()
    } else {
      s.src = name + '.js'
      s.onload = ok
      s.onerror = () => fail(Error(name + '.js'))
      document.head.append(s)
    }
  })
}
