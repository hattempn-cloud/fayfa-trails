import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { rng } from './src/core.mjs'
import { A, gatePoint, gateSteps, gateYaw, leftFork, plan, rightFork, lower, houseRoutes, fourSteps, taif, stairSteps, inPoly } from './src/world/bazaarPlan.mjs'
import { Solids } from './src/world/collide.mjs'
import { Ground } from './src/world/ground.mjs'
import { Kit } from './src/world/kit.mjs'
import { Market } from './src/world/market.mjs'
import { unpackWorld } from './src/world/pack.mjs'
import { Walker } from './src/world/walker.mjs'

const ground = new Ground(await unpackWorld(readFileSync('assets/world/fayfa.bin')))
const solids = new Solids()
// Build the market colliders with the in-game seed and order. No WebGL context required.
const m = Object.assign(Object.create(Market.prototype), {
  ground, solids, k: new Kit(), r: rng(90210), lamps: [], seats: [],
})
for (let i = 0; i < 5; i++) m.r()
m.paving()
plan.shops.forEach((b, i) => m.shop(b, i))
m.gate()
m.edges()
m.square()
m.lookout()

const [gx, gz] = gatePoint(0, 0)
const depth = (x, z) => (x - gx) * Math.sin(gateYaw) + (z - gz) * Math.cos(gateYaw)
function follow(points) {
  const walker = new Walker(ground, solids)
  walker.place(...points[0])
  for (const [x, z] of points.slice(1)) {
    const distance = () => Math.hypot(x - walker.p.x, z - walker.p.z)
    for (let i = 0; i < 950 && distance() > .1; i++) {
      walker.yaw = Math.atan2(x - walker.p.x, walker.p.z - z)
      walker.step({ y: Math.min(1, distance() * 2) }, 1 / 120)
      assert.equal(walker.climb, 0, 'unexpected climb')
      assert.ok(walker.grounded && Math.abs(walker.p.y - A) < .08, 'left the paved level')
    }
    assert.ok(distance() <= .1, 'blocked en route to ' + [x, z] + ' at ' + walker.p.toArray())
  }
  return walker
}

for (const [name, branch, destination] of [
  ['shaded left', leftFork.slice(0,-1),leftFork.at(-1)],
  ['main right', rightFork, plan.lanes[1].pts[1]],
  ['right to the return stairs', [...rightFork,plan.lanes[13].pts[1]], plan.lanes[13].pts[0]],
]) {
  test(name + ' market fork reaches its adjoining alley and returns through the gate', () => {
    const outward = [gatePoint(0, 1), ...branch, destination]
    follow([...outward, ...outward.slice(0, -1).reverse()])
  })
}

test('the shaded left fork continues to all four covered shops and back', () => {
  const gallery = plan.lanes.find(l => l.covered)
  const shops = plan.shops.map((b, i) => b.covered && m.thresholds[i])
    .filter(Boolean).sort((a, b) => b.x - a.x)
  assert.equal(shops.length, 4)
  const [turn] = gallery.pts
  const aisle = [gatePoint(0, 1), ...leftFork, turn]
  const trip = [...aisle]
  for (const { x, z } of shops) {
    const front = [x, turn[1]]
    trip.push(front, [x, z], front)
    aisle.push(front)
  }
  follow([...trip, ...aisle.slice(0, -1).reverse()])
})

test('all four side shops and the shop facing the gate can be entered and left', () => {
  assert.equal(m.thresholds.length, plan.shops.length)
  let entered = 0
  for (const [i, shop] of plan.shops.entries()) {
    if (shop.lane !== 0) continue
    const { x, z, y } = m.thresholds[i]
    const apron = gatePoint(0, shop.entry ? -6 : Math.max(-7.32,depth(x, z)))
    const gate = gatePoint(0, 0)
    const walker = follow([gate, apron, [x, z]])
    assert.ok(Math.abs(walker.p.y - y) < .005, 'shop floor ' + i)
    follow([[x, z], apron, gate])
    entered++
  }
  assert.equal(entered, 5)
})

test('the shop directly ahead stops pedestrians at the stock counter and the rear wall', () => {
  for (const side of [-.38, 0, .38]) {
    for (const front of [true, false]) {
      const start = gatePoint(side, front ? -5.8 : -11.1)
      const [x, z] = gatePoint(side, front ? -12 : -6)
      const walker = new Walker(ground, solids)
      walker.place(...start, Math.atan2(x - start[0], start[1] - z))
      for (let tick = 0; tick < 240; tick++) {
        walker.step({ y: 1, run: true }, 1 / 120)
        assert.equal(walker.climb, 0)
      }
      const v = depth(walker.p.x, walker.p.z)
      if (front) assert.ok(v < -8.85 && v > -9.75, 'missed the counter at ' + v)
      else assert.ok(v < -10.45 && v > -10.95, 'missed the back wall at ' + v)
    }
  }
})

test('sixteen real risers ascend beside the entrance shop and return to the forecourt', () => {
  const w=new Walker(ground,solids)
  const start=gatePoint(-2.34,-7.23), upper=gatePoint(-2.34,-11.17)
  w.place(...start)
  for(const [point,height] of [[upper,gateSteps.hi],[start,A]]) {
    const [x,z]=point
    const distance=()=>Math.hypot(w.p.x-x,w.p.z-z)
    for(let i=0;i<900 && distance()>.06;i++){
      w.yaw=Math.atan2(x-w.p.x,w.p.z-z)
      w.step({y:Math.min(1,distance()*2)},1/120)
      assert.equal(w.climb,0)
    }
    assert.ok(distance()<.07)
    assert.ok(Math.abs(w.p.y-height)<.045)
  }
})

test('the right-hand shop row leads into the main lane without a steep slope or sharp turn',()=>{
  const line=[gatePoint(0,0),...rightFork,...[1,2,3].map(i=>plan.lanes[i].pts[1])]
  let direction
  for(let i=1;i<line.length;i++){
    const [x,z]=line[i-1], dx=line[i][0]-x,dz=line[i][1]-z
    const a=Math.atan2(dx,dz)
    if(direction!=null)assert.ok(Math.acos(Math.cos(a-direction)) < Math.PI*32/180)
    direction=a
    for(let j=0;j<=20;j++){
      const t=j/20
      assert.ok(Math.abs(ground.height(x+t*dx,z+t*dz)-A)<.08, [i,j,x,z,ground.height(x+t*dx,z+t*dz)-A].join())
    }
  }
  follow([...line,...line.slice(0,-1).reverse()])
})

test('entrance geometry and surface attributes stay finite',()=>{
  for(const data of [m.k.p,m.k.n,m.k.c,m.k.f])assert.ok(data.every(Number.isFinite))
  assert.ok(m.k.i.every(i=>i>=0 && i<m.k.p.length/3))
  assert.equal(plan.shops.filter(b=>b.entry).length,1)
})

test('four 17 cm risers connect the shop level to the two timber benches and Taif House',()=>{
  const {n,rise}=stairSteps(fourSteps)
  assert.equal(n,4)
  assert.ok(Math.abs(rise-.17)<1e-6)
  assert.equal(m.seats.length,2)
  for(const s of m.seats){
    assert.ok(s.x<fourSteps.from[0] && s.x>taif.x+taif.d/2)
    assert.ok(Math.abs(ground.height(s.x,s.z)-lower-s.lift)<.01)
    assert.ok(solids.push({x:s.x+.06,z:s.z},.30,lower+s.lift,lower+s.lift+1.78,.46))
  }
  for(const z of [78.86,79.55,80.18]){
    const w=new Walker(ground,solids)
    w.place(-9.7,z,-Math.PI/2)
    const levels=new Set()
    while(w.p.x> -12.5 && levels.size<10){
      const start=w.p.x
      w.step({y:1},1/120)
      assert.ok(w.p.x<start && w.grounded && !w.climb)
      levels.add(Math.round((A-w.p.y)*100))
    }
    assert.deepEqual([...levels],[0,17,34,51,68])
  }
})

test('both Taif passages are clear of shop footprints, including rotated corners',()=>{
  for(const b of plan.shops){
    const left=Math.min(...plan.corners(b).map(p=>p[0]))
    assert.ok(left>=-11.5,JSON.stringify(b))
  }
  for(const i of [6,7,14,15,16,17])assert.equal(plan.lanes[i].shops,false)
})

test('the paved ramp reaches the landing and rises again without a climb',()=>{
  const w=new Walker(ground,solids)
  for(const [x,yaw,sgn] of [[-9.81,-Math.PI/2,-1],[-12.18,Math.PI/2,1]]){
    w.place(x,77.965,yaw)
    const h=new Set()
    for(let j=0;j<260 && (w.p.x-x)*sgn<2.36;j++){
      w.step({y:1},1/120)
      assert.ok(w.grounded && !w.climb,JSON.stringify(w.p))
      h.add(Math.round(100*(A-w.p.y)))
    }
    assert.ok(h.size>=25 && h.has(0) && h.has(68),JSON.stringify([...h]))
  }
})

test('the house blocks the centre and both sides lead to the two wings of the lookout',()=>{
  const player=new Walker(ground,solids)
  player.place(-15.2,79.6,-Math.PI/2)
  for(let i=0;i<360;i++)player.step({y:1},1/120)
  assert.ok(player.p.x > taif.x+taif.d/2 && player.p.x < -18)
  for(const route of houseRoutes){
    const line=[[-12.21,79.1],...[...route,8,9].flatMap(i=>plan.lanes[i].pts),[-51,85.35],[-60,85.35],
      [-61,72.4],[-68.35,72.55],[-68.35,93.95],[-58,93.95],[-58,85.35]]
    player.place(...line[0])
    for(const [x,z] of [...line,...line.slice().reverse()]){
      const dist=()=>Math.hypot(x-player.p.x,z-player.p.z)
      for(let i=0;i<1800&&dist()>.1;i++){
        player.yaw=Math.atan2(x-player.p.x,player.p.z-z)
        player.step({y:Math.min(1,dist()*2)},1/120)
        assert.ok(!player.climb && player.grounded && Math.abs(player.p.y-lower)<.05,JSON.stringify({pos:player.p,x,z}))
      }
      assert.ok(dist()<.11,'Blocked near '+player.p.toArray()+' going to '+[x,z])
    }
  }
})

test('the L-shaped floor has a cutout, two long valley edges, and one unobstructed entrance',()=>{
  const {poly}=plan.squares[1]
  assert.equal(poly.length,6)
  let area=0
  for(let i=0;i<6;i++){
    const [x,z]=poly[i],[u,v]=poly[(i+1)%6]
    assert.ok(x===u || z===v)
    area+=x*v-u*z
  }
  assert.ok(Math.abs(area)/2>600)
  assert.ok(inPoly(-65,72,poly) && inPoly(-41,93,poly) && !inPoly(-44,76,poly))
  assert.equal([...m.rimPosts.values()].filter(post=>post.used===1).length,2)
  for(const z of [84.14,85.35,86.56])assert.ok(!solids.push({x:-39.25,z},.3,lower,lower+1.78,.46))
  for(const [x,z] of [[-69.22,82],[-61,69.76],[-54.12,76],[-48,80.94],[-39.32,92],[-66,95.85]])
    assert.ok(solids.push({x,z},.3,lower,lower+1.78,.46))
})
