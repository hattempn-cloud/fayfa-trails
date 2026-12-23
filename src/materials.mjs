import * as T from 'three'
export let rawGeometry, species, relief, branchGeometry
import { WIDTH, HEIGHT, waterMap } from './water.mjs'
export const maps = {}
export function scalarTexture(bytes, w, h, mips = true) {
  let tex = new T.DataTexture(bytes, w, h, T.RedFormat, T.UnsignedByteType)
  tex.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = mips
  tex.wrapS = T.ClampToEdgeWrapping
  tex.wrapT = T.RepeatWrapping
  tex.needsUpdate = true
  return tex
}
function phoneTexture(t, key) {
  const image = t.image,
    w = image.width,
    h = image.height
  const sky = ['monsoon', 'morning', 'rain', 'dusk'].includes(key)
  const cap = sky
    ? 2048
    : /^leaves/.test(key)
      ? 1782
      : /^tree/.test(key)
        ? 1008
        : ['roadColor', 'roadNormal', 'fineNormal'].includes(key)
          ? 1024
          : 768
  if (w <= cap) return
  const canvas = document.createElement('canvas')
  canvas.width = cap
  canvas.height = Math.round((h * cap) / w)
  const g = canvas.getContext('2d')
  if (!g) return
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, 0, 0, canvas.width, canvas.height)
  t.image = canvas
  t.needsUpdate = true
}
// The open world has its own relief and skips the race's landscape.
export async function loadSurfaces(phone = false, race = true) {
  const [{ surfaces }, collection, survey] = await Promise.all([
    import('./surfaces.mjs'),
    import('./flora.mjs'),
    race ? import('./relief.mjs') : null,
  ])
  const landscape = survey?.readRelief()
  const { plants } = collection
  rawGeometry = collection.rawGeometry
  species = collection.species
  branchGeometry = collection.branches
  const tex = new T.TextureLoader()
  const jobs = Object.entries({ ...surfaces, ...plants }).map(async ([key, [src, srgb]]) => {
    if (race && /^(slate|souq|talqah)/.test(key)) return
    const t = await tex.loadAsync(src)
    if (phone) phoneTexture(t, key)
    t.name = key
    t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace
    t.wrapS = T.RepeatWrapping
    if (!['monsoon', 'morning', 'rain', 'dusk'].includes(key)) t.wrapT = T.RepeatWrapping
    t.anisotropy = ['roadColor', 'roadNormal', 'fineNormal', 'gutter','slate','slateN','souqWall','souqWallN','souqPave','souqPaveN','stone','stoneN'].includes(key)
      ? phone
        ? 8
        : 12
      : phone
        ? 2
        : 4
    maps[key] = t
  })
  maps.water = scalarTexture(waterMap(), WIDTH, HEIGHT)
  maps.water.anisotropy = 8
  ;[relief] = await Promise.all([landscape, ...jobs])
}
