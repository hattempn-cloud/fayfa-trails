import thicketMap from '../assets/materials/thicket.webp'
import thicketN from '../assets/materials/thicketN.jpg'
import aroadColor from '../assets/materials/roadColor.webp'
import aroadNormal from '../assets/materials/roadNormal.jpg'
import afineNormal from '../assets/materials/fineNormal.jpg'
import agutter from '../assets/materials/gutter.webp'
import arock from '../assets/materials/rock.webp'
import arockN from '../assets/materials/rockN.jpg'
import agrass from '../assets/materials/grass.webp'
import astone from '../assets/materials/stone.webp'
import astoneN from '../assets/materials/stoneN.jpg'
import astucco from '../assets/materials/stucco.webp'
import aconcrete from '../assets/materials/concrete.webp'
import amoss from '../assets/materials/moss.webp'
import amonsoon from '../assets/materials/monsoon.webp'
import amorning from '../assets/materials/morning.webp'
import arain from '../assets/materials/rain.webp'
import adusk from '../assets/materials/dusk.webp'
import figBark from '../assets/flora/talqah.webp'
import figBarkN from '../assets/flora/talqahN.webp'
import slate from '../assets/materials/slate_Diffuse.jpg'
import slateN from '../assets/materials/slate_nor_gl.jpg'
import souqWall from '../assets/materials/souqWall.webp'
import souqWallN from '../assets/materials/souqWallN.webp'
import souqPave from '../assets/materials/souqPave.webp'
import souqPaveN from '../assets/materials/souqPaveN.webp'

export const surfaces = {
  slate: [slate, true],
  slateN: [slateN, false],
  souqWall: [souqWall, true],
  souqWallN: [souqWallN, false],
  souqPave: [souqPave, true],
  souqPaveN: [souqPaveN, false],
  roadColor: [aroadColor, true],
  roadNormal: [aroadNormal, false],
  fineNormal: [afineNormal, false],
  gutter: [agutter, true],
  rock: [arock, true],
  rockN: [arockN, false],
  grass: [agrass, true],
  groundCover: [thicketMap, true],
  groundCoverN: [thicketN, false],
  stone: [astone, true],
  stoneN: [astoneN, false],
  stucco: [astucco, true],
  concrete: [aconcrete, true],
  moss: [amoss, true],
  monsoon: [amonsoon, false],
  morning: [amorning, false],
  rain: [arain, false],
  dusk: [adusk, false],
  talqah: [figBark, true],
  talqahN: [figBarkN, false],
}
