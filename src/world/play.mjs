import * as T from 'three'
import {
  V,
  sin,
  cos,
  abs,
  min,
  max,
  clamp,
  mix,
  damp,
  wrap,
  hypot,
  atan2,
  smooth,
  exp,
  PI,
  round,
} from '../core.mjs'
import { U } from '../light.mjs'
import { Car, paints } from '../auto.mjs'
import { Cockpit } from '../cabin.mjs'
import { Windscreen } from '../splatter.mjs'
import { gear } from '../race.mjs'
import { Vehicle, RADIUS } from './vehicle.mjs'
import { Walker, EYE } from './walker.mjs'
import { Guide } from './guide.mjs'
import { Traffic } from './traffic.mjs'
import { weathers } from './weather.mjs'
import { Governor, levels } from './quality.mjs'
import { landmarks, toLocal } from './geo.mjs'
import { pavement, inPoly, terrace, tree, gatePoint, gateYaw } from './bazaarPlan.mjs'

export const STEP = 1 / 120
// Aligned with the right-hand lane at the Bardan viewpoint approach.
export const START = { x: 891.68, z: 2278.9664, yaw: -0.02 }
export const places = landmarks.map((l) => ({
  ...l,
  ...toLocal(l.lat, l.lon),
}))
export const views = ['chase', 'close', 'cabin']
const REST = 0.33,
  SAG = 0.375

export class Play {
  constructor(world, controls, settings, notify = () => {}) {
    this.world = world
    this.controls = controls
    this.s = settings
    this.notify = notify
    const { ground, solids, scene } = world
    this.ground = ground
    this.solids = solids
    this.vehicle = new Vehicle(ground, solids)
    this.walker = new Walker(ground, solids)
    this.car = new Car(scene, settings.paint, true, false, 0, settings.model)
    this.car.livery(0)
    this.car.stripes.visible = false
    this.cockpit = new Cockpit(scene, this.car, world.renderer)
    this.glass = new Windscreen(U)
    this.guide = new Guide(ground)
    scene.add(this.guide.mesh)
    this.traffic = new Traffic(scene, ground)
    this.governor = new Governor(world.phone)
    this.mode = 'drive'
    this.view = 0
    this.aerial = false
    this.orbit = { x: 0, y: 0 }
    this.drone = { yaw: 0, pitch: 0.55, dist: 190 }
    this.time = 0
    this.clock = 0
    this.buffer = 0
    this.paused = true
    this.lights = null
    this.seen = new Set()
    this.metres = 0
    this.hud = {}
    this.camYaw = 0
    this.camDist = 6.6
    this.blend = 0
    this.from = { p: V(), q: new T.Quaternion(), fov: 60 }
    this.carBox = {
      t: 0,
      x: 0,
      z: 0,
      hw: 0.97,
      hd: 2.3,
      c: 1,
      s: 0,
      y0: 0,
      y1: 0,
      car: true,
    }
    this.trunks = []
    this.trunkAt = V(1e9, 0, 0)
    this.steady = 0
    this.safe = { car: null, foot: null }
    this.near = null
  }
  // Start from a checked save, or from the viewpoint road.
  begin(save) {
    const start = save?.car ?? START
    this.putCar(start.x, start.z, start.yaw, !save)
    this.mode = 'drive'
    if (save) {
      this.seen = new Set(save.seen)
      this.metres = save.metres
      if (save.mode === 'walk') {
        this.mode = 'walk'
        this.walker.place(save.foot.x, save.foot.z, save.foot.yaw)
        if(save.foot.upper===true && inPoly(save.foot.x,save.foot.z,terrace))
          this.walker.p.y=this.walker.previous.y=tree.y
        this.walker.pitch = clamp(save.foot.pitch || 0, -1.2, 1.2)
        this.refresh()
        const p = { x: this.walker.p.x, z: this.walker.p.z }
        this.solids.push(p, 0.3, this.walker.p.y, this.walker.p.y + 1.7)
        if (hypot(p.x - this.walker.p.x, p.z - this.walker.p.z) > 0.05)
          this.walker.place(p.x, p.z, save.foot.yaw)
      }
      if (save.to) {
        const to = places.find((p) => p.id === save.to)
        if (to) this.guide.set(to, this.position)
      }
    }
    this.camYaw = this.vehicle.yaw
    this.controls.mode = this.mode
    this.refresh()
    this.settle()
    this.sync(1)
    this.camera(0.02, true)
  }
  settle() {
    // The walker's vehicle collider is already registered when loading a save.
    const skip = this.solids.skip
    this.solids.skip = this.carBox
    try {
      for (let i = 0; i < 60; i++) this.vehicle.step({ steer: 0, throttle: 0, brake: 0, hand: true }, STEP)
    } finally {
      this.solids.skip = skip
    }
    this.vehicle.previous.p.copy(this.vehicle.p)
    this.vehicle.previous.q.copy(this.vehicle.q)
  }
  // Place the car, but only where it stands level and clear of walls.
  putCar(x, z, yaw, exact = false) {
    const g = this.ground,
      v = this.vehicle
    v.place(x, z, yaw)
    if (exact) return true
    const blocked = () => {
      let hit = false
      const o = {}
      for (const a of [-1.9, 0, 1.9])
        this.solids.near(v.p.x + v.fwd.x * a, v.p.z + v.fwd.z * a, 0.95, (s) => {
          if (s === this.carBox || s.y1 < v.p.y + 0.2 || s.y0 > v.p.y + 1.3) return
          if (this.solids.gap(s, v.p.x + v.fwd.x * a, v.p.z + v.fwd.z * a, o) < 0.85) hit = true
        })
      return hit
    }
    if (v.up.y > 0.86 && g.inside(x, z, 20) && !blocked()) return true
    this.toRoad(x, z, yaw)
    return false
  }
  toRoad(x, z, yaw) {
    const s = this.ground.net.snap(x, z, (e) => e.cls < 6 && e.length > 12)
    let to = atan2(s.dx, -s.dz)
    if (cos(to - yaw) < 0) to += PI
    const o = min(1.3, s.edge.half * 0.4),
      dx = sin(to),
      dz = -cos(to)
    this.vehicle.place(s.x - dz * o, s.z + dx * o, to)
  }
  get position() {
    return this.mode === 'walk' ? this.walker.p : this.vehicle.p
  }
  get heading() {
    return this.mode === 'walk' ? this.walker.yaw : this.vehicle.yaw
  }
  // Solid trunks around the player only; the forest has thousands.
  refresh() {
    const p = this.position
    if (this.trunkAt.distanceTo(p) > 14) {
      this.trunkAt.copy(p)
      this.trunks = []
      const c = 64,
        ci = Math.floor(p.x / c),
        cj = Math.floor(p.z / c)
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++)
          for (const o of this.world.plants.grove(ci + i, cj + j))
            for (let k = 0; k < o.length; k += 9) {
              if (o[k + 8] > 0 || hypot(o[k] - p.x, o[k + 2] - p.z) > 34) continue
              const h = o[k + 4]
              this.trunks.push({
                t: 1,
                x: o[k],
                z: o[k + 2],
                r: 0.035 * h + 0.06,
                y0: o[k + 1] - 1,
                y1: o[k + 1] + h * 0.7,
              })
            }
    }
    const loose = this.solids.loose
    loose.length = 0
    loose.push(...this.trunks)
    this.traffic.boxes(loose)
    const v = this.vehicle,
      b = this.carBox
    b.x = v.p.x
    b.z = v.p.z
    b.c = cos(v.yaw)
    b.s = -sin(v.yaw)
    b.y0 = v.p.y - 0.4
    b.y1 = v.p.y + 1.25
    loose.push(b)
  }
  // Tell whether the player can get in or out right now.
  get rideable() {
    if (this.aerial) return false
    if (this.mode === 'drive') return true
    const v = this.vehicle
    return (
      this.solids.gap(this.carBox, this.walker.p.x, this.walker.p.z, {}) < 2.2 &&
      abs(v.p.y - this.walker.p.y) < 2.4
    )
  }
  ride() {
    if (!this.rideable || this.blend > 0.25) return false
    const v = this.vehicle,
      w = this.walker
    if (this.mode === 'walk') {
      this.mode = 'drive'
      this.camYaw = v.yaw
      this.orbit.x = this.orbit.y = 0
    } else {
      if (abs(v.speed) > 2.2) {
        this.notify('slow')
        this.halt = 1.6
        return false
      }
      const spot = this.exitSpot()
      if (!spot) {
        this.notify('blocked')
        return false
      }
      this.mode = 'walk'
      w.place(spot.x, spot.z, v.yaw)
      w.pitch = 0
      this.safe.foot = { x: spot.x, z: spot.z }
    }
    this.transition()
    this.controls.clear()
    this.controls.mode = this.mode
    if (this.mode === 'drive') this.controls.unlock()
    this.refresh()
    this.notify(this.mode === 'walk' ? 'out' : 'in')
    return true
  }
  // Driver's side first, then the other side, then behind and ahead.
  exitSpot() {
    const v = this.vehicle,
      g = this.ground
    for (const [a, r] of [
      [0.1, -1.65],
      [0.1, 1.65],
      [-0.9, -1.75],
      [-0.9, 1.75],
      [-3, 0],
      [3.1, 0],
      [0, -2.6],
      [0, 2.6],
    ]) {
      const q = {
          x: v.p.x + v.fwd.x * a + v.right.x * r,
          z: v.p.z + v.fwd.z * a + v.right.z * r,
        },
        x0 = q.x,
        z0 = q.z,
        y = this.walker.floor(q.x, q.z, v.p.y + 0.8)
      if (abs(y - v.p.y) > 1.1) continue
      this.solids.push(q, 0.34, y, y + 1.75)
      if (hypot(q.x - x0, q.z - z0) > 0.45) continue
      if (g.normal(q.x, q.z, V(), 0.3).y < 0.6) continue
      return q
    }
    return null
  }
  transition() {
    const c = this.world.cam
    this.from.p.copy(c.position)
    this.from.q.copy(c.quaternion)
    this.from.fov = c.fov
    this.blend = 1
  }
  cycle() {
    if (this.aerial) return this.fly(false)
    if (this.mode !== 'drive') return
    this.view = (this.view + 1) % views.length
    this.orbit.x = this.orbit.y = 0
    this.transition()
    this.notify('view')
  }
  fly(on = !this.aerial) {
    this.aerial = on
    this.drone.yaw = this.heading
    this.controls.clear()
    this.controls.mode = on ? 'aerial' : this.mode
    if (on) this.controls.unlock()
    this.transition()
    this.notify('view')
  }
  recover() {
    const now = this.time
    if (this.mode === 'drive') {
      const p = this.vehicle.p
      this.toRoad(p.x, p.z, this.vehicle.yaw)
      this.settle()
      this.camYaw = this.vehicle.yaw
    } else {
      const w = this.walker,
        again = now - (this.recovered ?? -99) < 6
      const s = again || !this.safe.foot ? this.ground.net.snap(w.p.x, w.p.z) : this.safe.foot
      w.place(s.x, s.z, w.yaw)
    }
    this.recovered = now
    this.over = 0
    this.transition()
    this.refresh()
    this.notify('recovered')
  }
  // Move the whole party to a landmark's arrival point.
  startAtGate() {
    this.guide.set(null)
    this.travel(places.find(p=>p.id==='market'))
    const [x,z]=gatePoint(0,2.93)
    this.mode=this.controls.mode='walk'
    this.walker.place(x,z,-gateYaw)
    this.walker.pitch=0
    this.safe.foot={x,z}
    this.gateIntro={x,z,d:1}
    this.refresh()
    this.sync(1)
    this.camera(.02,true)
  }
  travel(place) {
    this.gateIntro=null
    const s = this.world.street.stops[place.id] ?? this.ground.net.snap(place.x, place.z)
    this.mode = 'drive'
    this.aerial = false
    this.controls.mode = 'drive'
    // Off the through lane, facing the market gate. Fall back to the
    // road if another vehicle is already occupying the shoulder.
    if (place.id === 'market') this.putCar(50.746,74.176,-2.55359)
    else this.toRoad(s.x, s.z, s.yaw ?? atan2(s.dx, -s.dz))
    this.settle()
    this.camYaw = this.vehicle.yaw
    this.orbit.x = this.orbit.y = 0
    this.trunkAt.x = 1e9
    this.refresh()
    this.sync(1)
    this.blend = 0
    this.world.stale = true
    this.world.roadside.primed = false
    if (this.guide.to) this.guide.set(this.guide.to, this.position)
    this.camera(0.02, true)
  }
  step(input) {
    const v = this.vehicle
    if (this.mode === 'drive') {
      const d = this.pedals ?? (this.pedals = {})
      Object.assign(d, input.drive)
      if (this.halt > 0) {
        this.halt -= STEP
        d.throttle = 0
        d.brake = v.speed > 0.8 ? 1 : 0
        d.hand = true
      }
      this.solids.skip = this.carBox
      v.wet = U.uRain.value
      v.step(d, STEP)
      this.solids.skip = null
      this.metres += abs(v.speed) * STEP
      if (v.overturned || v.p.y < 200) this.over = (this.over ?? 0) + STEP
      else this.over = 0
      if (v.lost || this.over > 2.6) {
        v.lost = false
        this.recover()
      }
    } else {
      // The parked car holds its place on any slope.
      if (this.steady < 1.2) {
        this.solids.skip = this.carBox
        v.step({ steer: 0, throttle: 0, brake: 0, hand: true }, STEP)
        this.solids.skip = null
        this.steady = abs(v.speed) < 0.06 ? this.steady + STEP : 0
      } else {
        v.v.set(0, 0, 0)
        v.w.set(0, 0, 0)
        v.speed = 0
        v.previous.p.copy(v.p)
        v.previous.q.copy(v.q)
      }
      const w = this.walker
      w.step(this.aerial ? {} : input.move, STEP)
      this.metres += (w.speed || 0) * STEP
      if (w.grounded && w.climb <= 0 && (this.footAge = (this.footAge ?? 0) + STEP) > 1.5) {
        this.footAge = 0
        if (this.ground.normal(w.p.x, w.p.z, V(), 0.4).y > 0.8) this.safe.foot = { x: w.p.x, z: w.p.z }
      }
    }
    if (this.mode === 'drive') this.steady = 0
  }
  // Advance by real time. Physics always runs at 120 Hz.
  tick(real) {
    const dt = min(real, 0.1)
    const input = this.controls.read(dt),
      gaze = this.controls.gaze(dt)
    if (!this.paused) {
      this.time += dt
      this.buffer += dt
      let n = 0
      while (this.buffer >= STEP && n < 14) {
        this.step(input)
        this.buffer -= STEP
        n++
      }
      if (n === 14) this.buffer = 0
      this.refresh()
      const eye = this.position
      this.traffic.count([0, 3, 6][this.s.traffic] ?? 3)
      this.traffic.update(
        eye,
        [this.vehicle.p, this.walker.p].slice(0, this.mode === 'walk' ? 2 : 1),
        dt,
        this.time,
        this.world.cam
      )
      this.steering(gaze, dt)
    }
    this.sync(this.paused ? 1 : this.buffer / STEP)
    this.camera(dt)
    if (!this.paused) {
      if (U.uSeat.value && U.uRain.value > 0) {
        this.seat.turn = this.seat.steer
        this.tour.cars ??= []
        this.glass.advance(this.tour, dt)
        this.cockpit.wipers.pose(this.glass.sweep)
      } else if (this.glass.shown || this.glass.sweep >= 0) {
        this.glass.reset()
        this.cockpit.wipers.pose(-1)
      }
    }
    if (!this.paused) this.track(dt)
    return input
  }
  steering(gaze, dt) {
    if (this.aerial) {
      const d = this.drone
      d.yaw += gaze.x * 0.9
      d.pitch = clamp(d.pitch + gaze.y * 0.8, 0.12, 1.45)
      d.dist = clamp(d.dist * exp(gaze.zoom), 28, 1400)
      return
    }
    if (this.mode === 'walk') {
      this.walker.look(gaze.x, -gaze.y)
      return
    }
    const o = this.orbit
    o.x += gaze.x
    o.y = clamp(o.y + gaze.y, -0.5, this.view === 2 ? 0.5 : 0.95)
    if (this.view === 2) o.x = clamp(o.x, -2.2, 2.2)
    if (this.view < 2 && gaze.zoom) this.reach = clamp((this.reach ?? 1) * exp(gaze.zoom), 0.7, 2.4)
    // Ease back behind the car while it is moving and nobody is looking around.
    if (gaze.idle > 1.6 && abs(this.vehicle.speed) > 2) {
      const k = 1 - exp(-1.9 * dt)
      o.x -= wrap(o.x) * k
      o.y -= o.y * k
    }
  }
  sync(alpha) {
    const v = this.vehicle,
      pose = v.blend(clamp(alpha)),
      car = this.car
    car.g.quaternion.copy(pose.q)
    car.g.position.copy(pose.p).addScaledVector(V(0, 1, 0).applyQuaternion(pose.q), -0.045)
    for (const w of car.wheels) {
      const s = v.wheels.find((q) => q.side === w.side && q.i === w.i)
      w.hub.position.y = RADIUS + clamp(SAG - s.length, -0.1, 0.075)
      if (!w.i) w.hub.rotation.y = (w.side === 1 ? 0 : PI) - v.steer
      w.wh.rotation.x = -s.spin * w.side
    }
    const on = this.mode === 'drive'
    car.signals(on && (v.brake > 0.05 || this.halt > 0), false, this.time, abs(v.speed))
    if (!this.lit && !(on && (v.brake > 0.05 || this.halt > 0))) {
      // Tail lamps are off by day; the race keeps them on.
      car.light.color.setRGB(0.3, 0.012, 0.008)
      for (const h of car.halos) h.material.opacity = 0
    }
    const w = this.walker
    this.foot = (this.foot ?? V()).lerpVectors(w.previous, w.p, clamp(alpha))
  }
  // Keep the camera above the ground and in front of walls.
  clearance(focus, pos) {
    const d = V().subVectors(pos, focus),
      l = d.length()
    d.multiplyScalar(1 / l)
    this.solids.skip = this.carBox
    const free = max(1.6, this.solids.ray(focus.x, focus.y, focus.z, d.x, d.y, d.z, l + 0.4) - 0.3)
    this.solids.skip = null
    const reach = min(l, free)
    // Pull in at once, let out slowly.
    this.pull = reach < (this.pull ?? 99) ? reach : min(reach, this.pull + (this.frameDt ?? 0.016) * 5)
    pos.copy(focus).addScaledVector(d, min(l, this.pull))
    let lift = 0
    for (const t of [0.35, 0.6, 0.8, 1]) {
      const x = mix(focus.x, pos.x, t),
        z = mix(focus.z, pos.z, t),
        y = mix(focus.y, pos.y, t),
        g = this.ground.height(x, z, focus.y + 3)
      lift = max(lift, (g + 0.55 - y) / t)
    }
    pos.y += max(0, lift)
  }
  camera(dt, cut = false) {
    this.frameDt = dt
    const cam = this.world.cam,
      v = this.vehicle,
      car = this.car.g
    cam.up.set(0, 1, 0)
    this.cockpit.g.visible = false
    this.car.g.visible = true
    U.uSeat.value = 0
    this.world.dry = 0.6
    this.world.mirror = null
    let fov = 58
    const portrait = cam.aspect < 0.9
    if (this.aerial) {
      const d = this.drone,
        c = this.position,
        f = (this.hover = (this.hover ?? c.clone()).lerp(c, cut ? 1 : 1 - exp(-6 * dt))),
        h = d.dist * cos(d.pitch)
      cam.position.set(f.x - sin(d.yaw) * h, f.y + sin(d.pitch) * d.dist, f.z + cos(d.yaw) * h)
      cam.position.y = max(cam.position.y, this.ground.height(cam.position.x, cam.position.z) + 6)
      cam.lookAt(f.x, f.y + 1, f.z)
      fov = 52
    } else if (this.mode === 'walk') {
      const w = this.walker,
        run = smooth(3, 6, w.speed || 0),
        k = this.s.bob ? smooth(0.4, 2, w.speed || 0) * (w.grounded ? 1 : 0) : 0,
        b = w.stride * (2.45 - 0.55 * run)
      const p = this.foot
      cam.position.set(
        p.x + cos(w.yaw) * sin(b) * 0.018 * k,
        p.y + EYE + (w.lift ?? 0) + (abs(cos(b)) - 0.6) * (0.028 + 0.022 * run) * k,
        p.z + sin(w.yaw) * sin(b) * 0.018 * k
      )
      cam.rotation.set(w.pitch, -w.yaw, 0, 'YXZ')
      fov = 66 + run * 4
        // Establishing view from the street. The player stays off the road
        // and the camera moves in on the first step or look.
        if(this.gateIntro){
          const g=this.gateIntro
          if(hypot(p.x-g.x,p.z-g.z)>.035||abs(w.yaw+gateYaw)+abs(w.pitch)>.017||g.d<1)
            g.d=max(0,g.d-dt*1.55)
          const d=smooth(0,1,g.d)
          cam.position.x+=sin(gateYaw)*3.36*d
          cam.position.z+=cos(gateYaw)*3.36*d
          cam.rotation.x+=.062*d
          fov-=6*d
          if(!g.d)this.gateIntro=null
        }
    } else if (this.view === 2) {
      const yaw = v.yaw,
        c = (this.seat ??= {
          p: V(),
          nod: 0,
          lean: 0,
          angle: 0,
          charge: 0,
          boost: false,
          d: 0,
        })
      c.p.copy(v.p)
      c.v = abs(v.speed)
      c.steer = v.steer / 0.4
      c.slip = max(...v.wheels.map((q) => q.slip))
      c.gear = v.gear < 0 ? 'R' : gear(c.v * 1.9)
      c.brake = v.brake > 0.05
      const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
      const r = (this.tour ??= { tour: true, dir: 1, clock: 0 })
      r.you = c
      r.heading = names[round(((yaw + 2 * PI) % (2 * PI)) / (PI / 4)) % 8]
      // Buzz a little on loose ground.
      const rough = max(...v.wheels.map((q) => (q.touch ? q.surface : 0))) * smooth(1, 9, c.v) * 0.0022
      this.cockpit.pose(cam, r, this.car, this.time, sin(this.time * 71) * rough, portrait, 0, 0)
      const up = V(0, 1, 0).applyQuaternion(car.quaternion)
      const turn = new T.Quaternion().setFromAxisAngle(up, -this.orbit.x)
      cam.quaternion.premultiply(turn)
      cam.rotateX(-this.orbit.y * 0.8)
      U.uGlassRay.value.setFromMatrix4(
        new T.Matrix4().makeRotationFromQuaternion(car.quaternion.clone().invert().multiply(cam.quaternion))
      )
      fov = cam.fov
      this.car.g.visible = false
      this.world.dry = 2.6
      this.world.mirror = { cockpit: this.cockpit, car: this.car }
    } else {
      const close = this.view === 1,
        speed = abs(v.speed),
        size = (this.reach ?? 1) * (portrait ? 1.12 : 1)
      // Follow the direction of travel, damped, and reverse without spinning.
      const flow = speed > 3 && v.speed > 0 ? atan2(v.v.x, -v.v.z) : v.yaw
      const want = v.yaw + clamp(wrap(flow - v.yaw), -0.5, 0.5) * 0.55
      if (cut) this.camYaw = want
      this.camYaw += wrap(want - this.camYaw) * (1 - exp(-(3.2 + speed * 0.12) * dt))
      const slope = clamp(v.fwd.y, -0.4, 0.4)
      this.camSlope = cut ? slope : damp(this.camSlope ?? slope, slope, 2.6, dt)
      const yaw = this.camYaw + this.orbit.x,
        level = cos(this.orbit.x),
        pitch = clamp((close ? 0.17 : 0.2) + this.orbit.y - this.camSlope * 0.8 * level, -0.35, 1.35),
        dist = ((close ? 5 : 6.7) + min(1.4, speed * 0.05)) * size
      const focus = V(car.position.x, car.position.y + (close ? 1.02 : 1.18), car.position.z)
      cam.position.set(
        focus.x - sin(yaw) * cos(pitch) * dist,
        focus.y + sin(pitch) * dist,
        focus.z + cos(yaw) * cos(pitch) * dist
      )
      if (cut) this.pull = 99
      this.clearance(focus, cam.position)
      cam.lookAt(
        focus.x + sin(yaw) * 1.6,
        focus.y + 0.28 + this.camSlope * 1.2 * level,
        focus.z - cos(yaw) * 1.6
      )
      fov = (close ? 62 : 58) + min(7, speed * 0.22)
    }
    if (portrait) fov = min(86, fov * 1.22)
    cam.fov = fov
    if (this.blend > 0) {
      this.blend = cut ? 0 : max(0, this.blend - dt / 0.55)
      const k = smooth(0, 1, this.blend)
      cam.position.lerp(this.from.p, k)
      cam.quaternion.slerp(this.from.q, k)
      cam.fov = mix(cam.fov, this.from.fov, k)
    }
    this.car.detail(cam.position, cam.projectionMatrix.elements[5] * 540, false)
    // Rim of the car near the lens in tight corners.
    cam.near = this.mode === 'drive' && this.view === 2 && !this.aerial ? 0.12 : 0.2
  }
  setDestination(place) {
    const ok = this.guide.set(place, this.position)
    this.arrived = false
    return ok
  }
  track(dt) {
    const p = this.position
    this.info = this.guide.update(p, dt, this.mode === 'drive' || this.aerial)
    if (
      this.info &&
      this.info.straight <
        (this.guide.to.id === 'market' ? 16 : 38) +
          (this.guide.end &&
          hypot(this.guide.end.x - this.guide.to.x, this.guide.end.z - this.guide.to.z) > 30
            ? 40
            : 0)
    ) {
      const place = this.guide.to
      this.guide.set(null)
      this.info = null
      this.notify('arrived', place)
    }
    let near = null,
      best = 170
    for (const q of places) {
      const d = hypot(q.x - p.x, q.z - p.z)
      if (d < best) {
        best = d
        near = q
      }
    }
    if (near !== this.near) {
      this.near = near
      if (near) {
        const first = !this.seen.has(near.id)
        this.seen.add(near.id)
        this.notify('near', near, first)
      }
    }
    this.nearBy = best
  }
  surface() {
    const p = this.walker.p
    if (pavement(p.x, p.z) > -Infinity || this.ground.onTrail(p.x,p.z)) return 'stone'
    return this.ground.net.near(p.x, p.z, {}).gap < 0 ? 'road' : 'grass'
  }
  record() {
    const v = this.vehicle,
      w = this.walker,
      f = this.mode === 'walk' ? w.p : v.p,
      r = (n) => Math.round(n * 100) / 100
    return {
      mode: this.mode,
      car: { x: r(v.p.x), z: r(v.p.z), yaw: r(v.yaw) },
      foot: { x: r(f.x), z: r(f.z), yaw: r(w.yaw), pitch: r(w.pitch), upper:f.y>=tree.y-.2 && inPoly(f.x,f.z,terrace) },
      to: this.guide.to?.point ? null : (this.guide.to?.id ?? null),
      seen: [...this.seen],
      metres: Math.round(this.metres),
    }
  }
  restyle() {
    this.car.choose(this.s.model)
    this.car.paint.color.set(paints[this.s.paint][1])
    this.car.livery(0)
    this.cockpit.select(this.car)
  }
  get lit() {
    return this.lights ?? U.uDusk.value > 0.2
  }
  // Headlamps in the car, a torch on foot.
  beam() {
    if (!this.lit) return null
    if (this.mode === 'drive') return this.car.g
    const c = this.world.cam,
      t = (this.torch ??= { position: V(), quaternion: new T.Quaternion() })
    t.quaternion.copy(c.quaternion)
    // The lamp optics sit 2.4 m ahead of the anchor on a car.
    t.position.set(0.1, -0.86, 2.3).applyQuaternion(c.quaternion).add(c.position)
    return t
  }
  // A visitor on foot first sees the car some steps later. Its paint, glass
  // and reflections are prepared here, behind the loading screen, because
  // building them during a step would freeze the picture for a second.
  warm(w, h) {
    if (this.mode !== 'walk') return
    const p = this.vehicle.p
    this.world.look([p.x + 5, p.y + 2.3, p.z + 5], [p.x, p.y + 0.6, p.z])
    this.draw(w, h)
    this.camera(0.02, true)
  }
  draw(w, h) {
    const world = this.world,
      [pw, ph] = world.pixels(w, h)
    if (world.stale || (world.level.reflect && world.reflectedAt?.distanceTo(this.vehicle.p) > 260))
      world.reflect(this.vehicle.p, this.car)
    world.roads.vehicle(this.car.g, this.car.light.color.r)
    world.frame(
      pw,
      ph,
      this.time,
      this.aerial && this.drone.dist > 90
        ? this.position
        : this.mode === 'walk'
          ? this.focus(world.cam)
          : this.car.g.position,
      this.beam()
    )
  }
  // Shadows reach further in the direction the walker is looking.
  focus(cam) {
    const d = cam.getWorldDirection(V()),
      l = hypot(d.x, d.z) || 1
    return V(cam.position.x + (d.x / l) * 32, cam.position.y - 1, cam.position.z + (d.z / l) * 32)
  }
}
export { weathers, levels }
