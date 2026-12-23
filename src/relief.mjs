import packed from '../assets/terrain/relief.bin'
import { unpackTerrain } from './range.mjs'
import { assetBytes } from './bytes.mjs'
export function readRelief() {
  return unpackTerrain(assetBytes(packed))
}
