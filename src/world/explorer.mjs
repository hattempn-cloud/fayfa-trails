import * as T from 'three'
import { V, min, max, round } from '../core.mjs'
import { loadSurfaces } from '../materials.mjs'
import { Atmosphere, U } from '../light.mjs'
import { alignLights, nearestLamps } from '../lamplight.mjs'
import { Reflection } from '../auto.mjs'
import { assetBytes } from '../bytes.mjs'
import { unpackWorld } from './pack.mjs'
import { Ground, SW, SH } from './ground.mjs'
import { TerrainView, lightField, bytesTexture } from './terrain.mjs'
import { roadViews } from './roadView.mjs'
import { Village } from './houses.mjs'
import { Solids } from './collide.mjs'
import { Market } from './market.mjs'
import { Street } from './street.mjs'
import { coffeeWalk } from './coffee.mjs'
import { Roadside } from './roadside.mjs'
import { Plants } from './plants.mjs'
import { Rain } from './rain.mjs'
import { Lens } from './lens.mjs'
import { weathers } from './weather.mjs'
import { levels } from './quality.mjs'
import packed from '../../assets/world/fayfa.bin'
import coreImage from '../../assets/world/core.webp'
import outerImage from '../../assets/world/outer.webp'

const breathe = () => new Promise((ok) => setTimeout(ok, 0))
// The world and everything that draws it. The game rules live in play.mjs.
export class Explorer {
  constructor(canvas, { phone = false, atlas = true } = {}) {
    this.atlas = atlas
    this.canvas = canvas
    this.phone = phone
    this.level = levels[phone ? 'medium' : 'high']
    this.scale = 1
  }
  async load(progress = () => {}) {
    const r = (this.renderer = new T.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    }))
    r.info.autoReset = false
    const tex = new T.TextureLoader()
    const image = async (src) => {
      const t = await tex.loadAsync(src)
      t.colorSpace = T.SRGBColorSpace
      t.flipY = false
      t.anisotropy = 4
      return t
    }
    const [pack, core, outer] = await Promise.all([
      unpackWorld(assetBytes(packed)),
      image(coreImage),
      image(outerImage),
      loadSurfaces(this.phone, false),
    ])
    progress(0.22, 'terrain')
    await breathe()
    this.ground = new Ground(pack, {atlas: this.atlas})
    progress(0.42, 'terrain')
    await breathe()
    const scene = (this.scene = new T.Scene())
    U.uWorld.value = 1
    U.uMirrorActive ??= { value: 0 }
    // Vehicle and plant shaders declare the race's ridge shadow map. Bind a
    // valid comparison texture; uShadowStep keeps it unused here.
    const depth = new T.DepthTexture(4, 4, T.UnsignedIntType)
    depth.compareFunction = T.LessEqualCompare
    this.unusedShadow = new T.WebGLRenderTarget(4, 4, { depthTexture: depth })
    r.initRenderTarget(this.unusedShadow)
    U.uValleyShadow.value = depth
    this.air = new Atmosphere(scene, r)
    this.air.sky.scale.setScalar(4.5)
    this.terrain = new TerrainView(this.ground, { core, outer }, this.phone ? { fine: false } : {})
    scene.add(this.terrain.mesh)
    scene.add((this.roads = roadViews(this.ground.net, this.ground)))
    progress(0.52, 'village')
    await breathe()
    this.solids = new Solids()
    this.village = new Village(this.ground, this.solids)
    this.roadside = new Roadside(this.ground.net, this.ground, this.solids)
    progress(0.64, 'market')
    await breathe()
    this.market = new Market(this.ground, this.solids)
    this.street = new Street(this.ground, this.solids)
    scene.add(this.village.group, this.roadside.group, this.market.group, this.street.group)
    this.coffee = coffeeWalk(this.ground,this.solids,this.market.material)
    scene.add(this.coffee.group)
    this.lamps = [...this.market.lamps, ...this.street.lamps,...this.coffee.lamps]
    progress(0.74, 'plants')
    await breathe()
    this.plants = new Plants(this.ground, {})
    scene.add(this.plants.group)
    this.rain = new Rain(scene)
    this.lens = new Lens(r)
    this.cam = new T.PerspectiveCamera(60, 1, 0.2, 30000)
    this.cam.layers.enable(1)
    this.reflection = new Reflection(r, scene)
    this.setLevel(this.level)
    this.setWeather(0)
    progress(0.82, 'plants')
  }
  setLevel(level, scale = this.scale) {
    this.level = level
    this.scale = scale
    this.plants.configure(level.plants)
    this.terrain.range = level.range
    this.terrain.uniforms.uLod.value.y = level.range
    const s = this.air.sun.shadow
    if (s.mapSize.x !== level.shadow) {
      s.mapSize.set(level.shadow, level.shadow)
      s.map?.dispose()
      s.map = null
    }
    this.resized = true
  }
  setWeather(i) {
    const w = (this.weather = weathers[i])
    this.air.apply(w)
    U.uWorldFog.value.set(...w.air)
    this.lens.final.uniforms.exposure.value = w.exposure
    // Sunlight, sky and ridge shadows over the whole mountain.
    const data = lightField(this.ground, U.uSun.value, this.village.shadows, (x, z) =>
      this.ground.mask('trees', x, z)
    )
    U.uWorldShade.value?.dispose()
    U.uWorldShade.value = bytesTexture(data, SW, SH, { mips: false })
    this.stale = true
  }
  // Light probes for the paint. Only sky, relief and roads are drawn.
  reflect(p, car) {
    const hide = [
        this.village.group,
        this.roadside.group,
        this.market.group,
        this.coffee.group,
        this.street.group,
        this.plants.group,
        this.rain.mesh,
      ],
      was = hide.map((o) => o.visible)
    const probe = (this.probe ??= new T.PerspectiveCamera(60, 1, 0.2, 30000))
    probe.position.copy(p)
    probe.updateMatrixWorld()
    hide.forEach((o) => (o.visible = false))
    const range = this.terrain.range
    this.terrain.range = 26
    this.terrain.update(probe, true)
    const seen = car.g.visible,
      capture = U.uCapture.value
    car.g.visible = false
    U.uCapture.value = 1
    const old = this.air.sky.position.clone()
    this.air.sky.position.copy(p)
    try {
      this.reflection.update(V(p.x, p.y + 1.2, p.z))
      if (this.level.reflect) this.reflection.capture(car, this.air.sky, 3)
    } finally {
      this.air.sky.position.copy(old)
      this.terrain.range = range
      U.uCapture.value = capture
      car.g.visible = seen
      hide.forEach((o, k) => (o.visible = was[k]))
      this.reflectedAt = p.clone()
      this.stale = false
      // The render state of the main view is rebuilt by the next frame.
      this.renderer.setRenderTarget(null)
    }
  }
  look(from, to, fov = 60) {
    this.cam.position.set(...from)
    this.cam.fov = fov
    this.cam.lookAt(...to)
  }
  // Size of the drawing buffer for a css size.
  pixels(w, h) {
    const native=globalThis.devicePixelRatio || 1
    // At Ultra, downsample fine stone edges on standard-DPI screens.
    // Limit the render target on very dense desktop panels.
    const target=this.level===levels.ultra && !this.phone?max(native,1.22):native
    const dpr = min(target, this.level.ratio, Math.sqrt(4650000/(w*h))),
      s = dpr * this.scale
    return [max(2, round(w * s)), max(2, round(h * s))]
  }
  // `focus` is where the detailed sun shadows are centred.
  frame(w, h, t = 0, focus = null, light = null) {
    const L = this.level,
      cam = this.cam,
      eye = cam.position
    this.lens.size(w, h, L)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.village.update(eye, L.houses)
    this.roads.thin(eye)
    this.plants.update(eye)
    this.roadside.update(eye, L.side)
    this.street.update(eye, 700)
    this.market.update(eye)
    this.coffee.update(eye)
    this.rain.update(cam, t, U.uShower.value, this.dry)
    this.terrain.uniforms.uCanopy.value = this.plants.reach.sparse
    this.air.follow(cam, t, focus ?? eye)
    if (light) alignLights(U, light, null)
    else U.uHead.value.set(0, -15000, 0)
    if (!this.lampAge || t - this.lampAge > 0.18 || t < this.lampAge) {
      this.lampAge = t
      for (const l of U.uLamps.value) l.set(0, -15000, 0)
      nearestLamps(U, this.lamps, focus ?? eye)
    }
    this.renderer.info.reset()
    if (this.mirror) {
      const { cockpit, car } = this.mirror
      if (Math.abs(t - (this.mirrorAge ?? -9)) > (L.mirror || 0.2)) {
        this.mirrorAge = t
        // The lowest level reflects the sky alone, which costs one draw call.
        const all = cockpit.scene
        if (!L.mirror) cockpit.scene = this.air.sky
        cockpit.renderBehind(car, this.air.sky, t, false, (c) => {
          c.far = 30000
          c.updateProjectionMatrix()
          c.updateMatrixWorld()
          if (L.mirror) this.terrain.update(c)
        })
        cockpit.scene = all
      }
    }
    this.terrain.update(cam)
    this.lens.draw(this.scene, cam)
  }
  dispose() {
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
