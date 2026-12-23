import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unpackWorld } from './src/world/pack.mjs'
import { Ground } from './src/world/ground.mjs'
import { Village } from './src/world/houses.mjs'
import { parkFor, parkHeight, parkKind } from './src/world/parks.mjs'
import { Solids } from './src/world/collide.mjs'
import { Vehicle } from './src/world/vehicle.mjs'
import { Play, START } from './src/world/play.mjs'
import { Walker } from './src/world/walker.mjs'
import { toLocal, toGeo, landmarks } from './src/world/geo.mjs'
import { survey, WALL, FOOTING } from './src/world/roadside.mjs'
import { pavement, plan, corner, stairSteps } from './src/world/bazaarPlan.mjs'
import { checkProgress, defaults } from './src/world/save.mjs'
import { Governor } from './src/world/quality.mjs'
import { words } from './src/world/words.mjs'

const { hypot, abs, atan2, sin, cos, PI, max, min } = Math
const pack = await unpackWorld(readFileSync('assets/world/fayfa.bin'))
const ground = new Ground(pack),
  net = ground.net
const place = (id) => {
  const l = landmarks.find((q) => q.id === id)
  return { ...l, ...toLocal(l.lat, l.lon) }
}
const stop = (id) => net.snap(place(id).x, place(id).z)

test('the parked car stays in its lane when starting or loading', () => {
  const { x, z, yaw } = START, solids = new Solids(), vehicle = new Vehicle(ground, solids)
  const snapped = net.snap(x, z)
  assert.ok(snapped.d > 1.1 && snapped.d < snapped.edge.half - 1.1)
  assert.ok(x > snapped.x && cos(yaw) > 0)
  vehicle.place(x,z,yaw)
  const carBox = { t:0, x,z, hw:.97, hd:2.3, c:cos(yaw), s:sin(yaw), y0:vehicle.p.y-.2, y1:vehicle.p.y+1.25 }
  solids.loose.push(carBox)
  const skip = solids.skip
  Play.prototype.settle.call({solids, vehicle, carBox})
  assert.ok(hypot(x-vehicle.p.x,z-vehicle.p.z)<.04)
  assert.equal(solids.skip,skip)
})

test('the atlas preserves the complete road graph and all existing plot IDs', () => {
  const original = new Ground(pack, { atlas: false })
  assert.equal(original.atlas, false)
  assert.equal(ground.atlas, true)
  for (const key of ['x', 'y', 'z', 's', 'nodes', 'edges', 'exits', 'classes', 'names'])
    assert.deepEqual(net[key], original.net[key], 'road data changed in ' + key)
  assert.equal(original.homes.length, 5082)
  assert.equal(original.homes.some((h) => h.outline || h.source), false)
  const ids = new Set(ground.homes.map((h) => h.id))
  assert.equal(ids.size, ground.homes.length, 'duplicate plot ID')
  for (const h of original.homes) assert.ok(ids.delete(h.id), 'lost or duplicate plot ' + h.id)
  assert.equal(ids.size, 10)
  for (const h of ground.homes) if (ids.has(h.id)) assert.equal(h.source, 'GBA')
})

test('all 8 OSM and 68 atlas footprints stay clear of the carriageways', () => {
  const outlines = ground.homes.filter((h) => h.outline)
  assert.equal(outlines.length, 76)
  for (const [source, count] of [['OSM', 8], ['GBA', 68]]) {
    const plots = outlines.filter((h) => h.source === source)
    assert.equal(plots.length, count)
    assert.equal(new Set(plots.map((h) => h.ref)).size, count, source + ' reference collision')
  }
  for (const h of outlines) {
    assert.ok(h.outline.length >= 3 && h.ref && h.height > 0, 'invalid plot ' + h.id)
    // Sample every side including the closing edge. Even halfway between
    // samples the clearance can decrease by at most a quarter of a metre.
    for (let i = 0; i < h.outline.length; i++) {
      const [x, z] = h.outline[i], [u, v] = h.outline[(i + 1) % h.outline.length]
      const steps = Math.ceil(hypot(u - x, v - z) * 2)
      assert.ok(steps > 0, 'invalid edge on plot ' + h.id)
      for (let j = 0; j < steps; j++) {
        const hit = net.near(x + (u - x) * j / steps, z + (v - z) * j / steps)
        assert.ok(hit.gap >= 0.95, 'road encroachment on plot ' + h.id)
      }
    }
  }
})

test('the atlas turns 22 inferred plots into two parks with one entrance each', () => {
  const homes = ground.homes.filter(parkFor)
  assert.equal(homes.length, 22)
  const district = Object.create(ground)
  district.homes = homes
  const enhanced = new Village(district)
  district.atlas = false
  const plain = new Village(district)
  for (const [name, count] of [['bardan', 12], ['dafra', 10]]) {
    const plots = homes.filter((h) => parkFor(h) === name)
    assert.equal(plots.length, count)
    assert.equal(plots.filter((h) => parkKind(h) === 'gate').length, 1)
    assert.equal(plain.group.getObjectByName('Park ' + name), undefined)
    const mesh = enhanced.group.getObjectByName('Park ' + name)
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
  }
  assert.deepEqual(enhanced.shadows.map((s) => s.h), homes.map(parkHeight))
})

test('the local frame is metric, north-up and round-trips', () => {
  const a = toLocal(17.2605, 43.1045)
  assert.ok(hypot(a.x, a.z) < 0.01)
  const north = toLocal(17.2705, 43.1045),
    east = toLocal(17.2605, 43.1145)
  assert.ok(north.z < -1100 && north.z > -1112, 'one hundredth of a degree north')
  assert.ok(east.x > 1058 && east.x < 1068, 'one hundredth of a degree east at 17.26 N')
  for (const l of landmarks) {
    const p = toLocal(l.lat, l.lon),
      q = toGeo(p.x, p.z)
    assert.ok(abs(q.lat - l.lat) < 1e-7 && abs(q.lon - l.lon) < 1e-7, l.id)
  }
})

test('landmarks sit on the coordinates of the brief', () => {
  // Written out again here, so that a slip in geo.mjs cannot pass unnoticed.
  const brief = {
    market: [17.2597673, 43.1048839],
    darah: [17.25591, 43.10604],
    lamah: [17.2555, 43.1139],
    bardan: [17.24053, 43.1123],
  }
  for (const [id, [lat, lon]] of Object.entries(brief)) {
    const p = place(id),
      q = toLocal(lat, lon)
    assert.ok(hypot(p.x - q.x, p.z - q.z) < 0.5, id)
  }
  const m = place('market')
  // The built square surrounds the pin.
  assert.ok(plan.squares.some((q) => hypot(q.x - m.x, q.z - m.z) < 50))
})

test('heights are unexaggerated and cover the mountain', () => {
  let lo = 1e9,
    hi = -1e9
  for (const h of ground.h) {
    lo = min(lo, h)
    hi = max(hi, h)
  }
  // Jabal Fayfa rises to roughly 1800 m above the valleys below 700 m.
  assert.ok(hi > 1650 && hi < 1950, 'summit ' + hi)
  assert.ok(lo > 200 && lo < 900, 'valley ' + lo)
  const peak = place('peak'),
    market = place('market')
  assert.ok(ground.height(peak.x, peak.z) > ground.height(market.x, market.z))
})

test('every landmark can be reached by road from the start', () => {
  const from = net.snap(890, 2279)
  for (const l of landmarks) {
    const r = net.route(from, stop(l.id))
    assert.ok(r && r.length > 0 && r.points.length > 1, l.id)
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i]
      assert.ok(hypot(a.x - b.x, a.z - b.z) < 30, l.id + ' has a gap')
    }
  }
})

// Points across every carriageway inside the detailed area.
function* lanes(step, across) {
  for (const e of net.edges)
    for (let s = 0; s < e.length; s += step) {
      const a = net.at(e, s),
        nx = cos(a.yaw),
        nz = sin(a.yaw)
      for (let o = -e.half + 0.2; o <= e.half - 0.1; o += across) {
        const x = a.x + nx * o,
          z = a.z + nz * o
        if (ground.inside(x, z, 5)) yield [x, z, a.y, e]
      }
    }
}

test('no ground, paving, house or wall stands in a road', () => {
  const near = {},
    hit = {},
    solids = new Solids()
  for (const it of survey(net, ground))
    if (it.kind !== FOOTING) solids.wall(it.a.x, it.a.z, it.b.x, it.b.z, it.kind === WALL ? 0.35 : 0.17, it.a.y - 1, it.a.y + 1)
  for (const h of ground.homes) solids.box(h.x, h.z, h.w / 2, h.d / 2, h.yaw, h.y - 5, h.y + 6)
  for (const b of plan.shops) solids.box(b.x, b.z, b.w / 2, b.d / 2, b.yaw, b.y - 3, b.y + 4)
  let count = 0,
    earth = 0
  for (const [x, z, y] of lanes(2.5, 0.9)) {
    count++
    net.near(x, z, near)
    if (ground.soil(x, z) > near.y + 0.05) earth++
    assert.ok(pavement(x, z) < near.y + 0.25, `paving in the road at ${x | 0}, ${z | 0}`)
    solids.near(x, z, 0.1, (o) => {
      if (o.y1 > y + 0.3 && o.y0 < y + 2.4)
        assert.ok(solids.gap(o, x, z, hit) >= 0, `obstacle in the road at ${x | 0}, ${z | 0}`)
    })
  }
  assert.ok(count > 300000)
  assert.ok(earth / count < 1e-4, 'soil above asphalt at ' + earth + ' points')
})

test('the corner building stands beside the bend on the slope side', () => {
  const h = ground.homes.find((q) => abs(q.x - corner.x) < 0.01 && abs(q.z - corner.z) < 0.01)
  assert.equal(h.floors, 3)
  assert.ok(net.near(38.4, corner.z, {}).gap > 0.9)
  assert.ok(ground.base(corner.x, corner.z + 10) < ground.base(corner.x, corner.z - 8) - 3)
})

function drive(points, seconds, top = 13) {
  const car = new Vehicle(ground, null),
    first = points[0],
    last = points.at(-1),
    near = {}
  car.place(first.x, first.z, atan2(points[1].x - first.x, first.z - points[1].z))
  let i = 0,
    worst = 0
  for (let t = 0; t < seconds; t += 1 / 120) {
    const p = car.p
    while (i < points.length - 1 && hypot(points[i].x - p.x, points[i].z - p.z) < 5 + abs(car.speed) * 0.35) i++
    if (hypot(last.x - p.x, last.z - p.z) < 6) return { done: true, worst, car }
    const q = points[i],
      far = points[min(points.length - 1, i + 4)]
    const wrap = (a) => atan2(sin(a), cos(a))
    const e = wrap(atan2(q.x - p.x, p.z - q.z) - car.yaw),
      bend = abs(wrap(atan2(far.x - q.x, q.z - far.z) - car.yaw))
    const want = max(3.2, top * (1 - min(0.78, bend * 0.85) - min(0.5, abs(e) * 0.6))),
      dv = want - car.speed
    car.step(
      {
        steer: max(-1, min(1, (e * 2.1) / (0.56 - 0.0135 * min(35, abs(car.speed))))),
        throttle: dv > 0 ? min(1, dv * 0.5 + 0.12) : 0,
        brake: dv < -1 ? min(1, -dv * 0.25) : 0,
      },
      1 / 120
    )
    worst = max(worst, net.near(p.x, p.z, near).gap)
    assert.ok(Number.isFinite(p.y) && !car.overturned && !car.lost)
  }
  return { done: false, worst, car }
}

test('the car drives from Nayd Al Darah to the market and on to Nayd Al Lamah', () => {
  for (const [a, b] of [
    ['darah', 'market'],
    ['market', 'lamah'],
  ]) {
    const r = drive(net.route(stop(a), stop(b)).points, 330)
    assert.ok(r.done, a + ' to ' + b)
    assert.ok(r.worst < 1.5, 'left the road by ' + r.worst)
  }
})

test('a parked car holds still on a slope', () => {
  const s = stop('darah'),
    a = net.at(s.edge, s.s),
    car = new Vehicle(ground, null)
  car.place(a.x, a.z, a.yaw)
  const idle = { steer: 0, throttle: 0, brake: 0, hand: true }
  for (let i = 0; i < 240; i++) car.step(idle, 1 / 120)
  const p = car.p.clone()
  for (let i = 0; i < 600; i++) car.step(idle, 1 / 120)
  assert.ok(car.p.distanceTo(p) < 0.05)
})

test('walking works in four directions and diagonals are not faster', () => {
  const w = new Walker(ground, new Solids())
  const go = (move, yaw = 0) => {
    w.place(40, 84.6, yaw)
    const a = w.p.clone()
    for (let i = 0; i < 90; i++) w.step(move, 1 / 60)
    return { x: w.p.x - a.x, z: w.p.z - a.z, d: hypot(w.p.x - a.x, w.p.z - a.z) }
  }
  const west = -PI / 2
  const f = go({ x: 0, y: 1 }, west),
    b = go({ x: 0, y: -1 }, -west),
    l = go({ x: -1, y: 0 }, 0),
    r = go({ x: 1, y: 0 }, PI),
    d = go({ x: 1, y: 1 }, west - PI / 4)
  for (const q of [f, b, l, r]) assert.ok(q.x < -1.2 && abs(q.z) < 0.6, 'all four lead west')
  assert.ok(d.d < f.d * 1.06, 'diagonal is normalised')
})

test('stairs are climbed and walls hold', () => {
  const solids = new Solids(),
    w = new Walker(ground, solids)
  const s = plan.stairs[0],
    dir = atan2(s.from[0] - s.to[0], s.to[1] - s.from[1])
  assert.ok(stairSteps(s).rise < 0.2)
  w.place(s.to[0] + 1, s.to[1], dir)
  const top = w.p.y
  // Stop on the landing in front of the old house, before its facade.
  for (let i = 0; i < 125; i++) w.step({ x: 0, y: 1 }, 1 / 60)
  assert.ok(abs(top - w.p.y - 4*.17)<.005, 'went down all four steps')
  w.yaw = dir + PI
  for (let i = 0; i < 163; i++) w.step({ x: 0, y: 1 }, 1 / 60)
  assert.ok(abs(w.p.y - top) < .005, 'and back up')
  w.place(40, 84.6, -PI / 2)
  solids.box(35, 84, 0.3, 4, 0, w.p.y - 1, w.p.y + 3)
  for (let i = 0; i < 360; i++) w.step({ x: 0, y: 1 }, 1 / 60)
  assert.ok(w.p.x > 35.3, 'stopped by the wall')
})

test('saved progress is validated before use', () => {
  const good = {
    v: 1,
    mode: 'walk',
    metres: 1200,
    to: 'market',
    seen: ['bardan', 5],
    car: { x: 890, z: 2279, yaw: 0 },
    foot: { x: 893, z: 2279, yaw: 1 },
  }
  const r = checkProgress(good)
  assert.equal(r.metres, 1200)
  assert.deepEqual(r.seen, ['bardan'])
  for (const bad of [
    null,
    {},
    7,
    { ...good, v: 2 },
    { ...good, mode: 'fly' },
    { ...good, car: { x: NaN, z: 0, yaw: 0 } },
    { ...good, foot: { x: 9e9, z: 0, yaw: 0 } },
  ])
    assert.equal(checkProgress(bad), null)
  assert.equal(defaults.lang, 'ar')
})

test('automatic quality steps down under load and never oscillates up a level', () => {
  const g = new Governor(false)
  for (let i = 0; i < 4000; i++) g.sample(1 / 20)
  assert.equal(g.level, 'low')
  for (let i = 0; i < 20000; i++) g.sample(1 / 120)
  assert.equal(g.level, 'low')
  assert.equal(g.scale, 1)
})

test('every label exists in Arabic and English', () => {
  for (const [k, v] of Object.entries(words)) {
    assert.equal(v.length, 2, k)
    assert.ok(v[0] && v[1], k)
  }
  for (const l of landmarks) assert.ok(l.ar && l.en && l.trust, l.id)
})
import { Market } from './src/world/market.mjs'
import { K, Kit } from './src/world/kit.mjs'
import { tree, rightFork } from './src/world/bazaarPlan.mjs'
import { rng } from './src/core.mjs'
test('the bazaar is walkable to the lookout, around Taif House and onto the cafe roof', () => {
  const g = Object.create(ground)
  g.patches = [...ground.patches]
  const solids = new Solids(), w = new Walker(g, solids)
  // Generate the real paths and colliders without the browser sign canvas or tree leaves.
  const m = Object.assign(Object.create(Market.prototype), {
    ground: g, solids, k: new Kit(), r: rng(90210), lamps: [], seats: [],
  })
  for (let i = 0; i < 5; i++) m.r()
  m.paving()
  plan.shops.forEach((b, i) => m.shop(b, i))
  m.gate()
  m.edges()
  m.square()
  m.lookout()
  solids.disc(tree.x, tree.z, 1.45, tree.y - 1, tree.y + 5)
  const outlook=plan.squares[1]
  const points = [[49,85.9], ...plan.lanes[0].pts, ...rightFork,...[1,2,3,4,5,6,7,17,8,9].flatMap(i=>plan.lanes[i].pts),[outlook.x,outlook.z]]
  w.place(...points[0])
  for (const [x, z] of [...points, ...points.slice().reverse()]) {
    const distance = () => hypot(x - w.p.x, z - w.p.z)
    for (let i = 0; i < 1000 && distance() > 0.1; i++) {
      w.yaw = atan2(x - w.p.x, w.p.z - z)
      w.step({ y: min(1, distance() * 1.75) }, 1 / 120)
      assert.equal(w.climb, 0)
    }
    assert.ok(distance() <= 0.1, 'blocked on the way to ' + x + ', ' + z+' at '+JSON.stringify(w.p))
  }
  assert.equal(m.thresholds.length, plan.shops.length)
  w.place(4,79.65)
  for(const [x,z] of [[4,86.07],[2.3,86.07],[.75,85.32],[2.3,86.07],[4,86.07],[4,79.65]]) {
    const distance=()=>hypot(w.p.x-x,w.p.z-z)
    for(let i=0;i<900&&distance()>.1;i++){
      w.yaw=atan2(x-w.p.x,w.p.z-z)
      w.step({y:min(1,distance()*1.75)},1/120)
      assert.equal(w.climb,0)
    }
    assert.ok(distance()<.11,'terrace access '+JSON.stringify(w.p))
    if(z>85)assert.ok(abs(w.p.y-tree.y)<.05,'stayed upstairs '+JSON.stringify(w.p))
  }
  for (const a of m.thresholds) {
    w.place(a.x, a.z)
    assert.ok(abs(w.p.y - a.y) < 0.001, 'resumed below a shop floor')
  }
})

test('faces of the building kit look the same way as their normals', () => {
  // The materials are double sided, so a reversed part is still drawn, but lit from behind.
  for (const [name, make] of Object.entries({
    rod: (k) => k.rod([0, 0, 0], [1, 0.4, 0.3], 0.1, 0xffffff, K.wood),
    post: (k) => k.rod([0, 0, 0], [0, 1, 0], 0.1, 0xffffff, K.wood),
    tube: (k) => k.tube([[0, 0, 0, 0.1], [0.2, 1, 0, 0.1], [0.4, 1.4, 0.3, 0.05]], 0xffffff, K.bark),
    lathe: (k) => k.lathe(0, 0, 0, [[0.2, 0], [0.3, 0.4], [0.1, 0.8]], 0xffffff, K.wood),
    box: (k) => k.box(0, 0, 0, 1, 1, 1, 0xffffff, K.wood),
  })) {
    const k = new Kit()
    make(k)
    for (let i = 0; i < k.i.length; i += 3) {
      const ids = k.i.slice(i, i + 3), [a, b, c] = ids.map((j) => k.p.slice(j * 3, j * 3 + 3))
      const u = b.map((v, j) => v - a[j]), v = c.map((w, j) => w - a[j])
      const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const facing = face.reduce((s, f, j) => s + f * ids.reduce((q, id) => q + k.n[id * 3 + j], 0), 0)
      assert.ok(facing > -1e-9, name + ' face ' + i / 3)
    }
  }
})

test('no source text was saved with the wrong encoding', async () => {
  const { readdirSync, readFileSync: read } = await import('node:fs')
  for (const dir of ['src/', 'src/world/'])
    for (const f of readdirSync(new URL(dir, import.meta.url))) {
      if (!/\.(mjs|css|html)$/.test(f)) continue
      const text = read(new URL(dir + f, import.meta.url), 'utf8')
      assert.doesNotMatch(text, /[\u00d8\u00d9][\u0080-\u00ff\u0152-\u2122]/, dir + f)
    }
})
