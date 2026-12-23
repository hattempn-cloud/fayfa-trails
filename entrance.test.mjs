import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { rng } from './src/core.mjs'
import { A, gatePoint, gateYaw, leftFork, plan, rightFork } from './src/world/bazaarPlan.mjs'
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
  ['left', leftFork, plan.lanes[1].pts[1]],
  ['right', rightFork, plan.lanes[13].pts[0]],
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
    const apron = gatePoint(0, shop.entry ? -6 : depth(x, z))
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
