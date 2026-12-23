import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { rng } from './src/core.mjs'
import { A, gatePoint, gateSteps, gateYaw, leftFork, plan, rightFork } from './src/world/bazaarPlan.mjs'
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
