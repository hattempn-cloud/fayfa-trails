import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {unpackWorld} from './src/world/pack.mjs'
import {Ground} from './src/world/ground.mjs'
import {Roadside} from './src/world/roadside.mjs'
import {Street} from './src/world/street.mjs'
import {Village} from './src/world/houses.mjs'
import {Plants} from './src/world/plants.mjs'
import {Walker} from './src/world/walker.mjs'
import {Solids} from './src/world/collide.mjs'
import {coffeeWalk} from './src/world/coffee.mjs'

import test from 'node:test'
for (const atlas of [true,false]) test('walk and run the coffee trail in both directions (building update '+atlas+')',async (t)=>{
  const previous=globalThis.document
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous})
  // Canvas painting is unnecessary for the CPU collision and geometry checks.
  globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>null})})}
  const pack=await unpackWorld(readFileSync(new URL('./assets/world/fayfa.bin',import.meta.url)))
  const g=new Ground(pack,{atlas:atlas}),solids=new Solids(),path=g.coffee
  assert(path?.length>10,'trail not installed')
  new Village(g,solids)
  new Roadside(g.net,g,solids)
  const street=new Street(g,solids),stop=street.stops.coffee
  const initial=solids.list.length
  const trail=coffeeWalk(g,solids,street.group.children[0].material)
  const count=trail.group.children.find(o=>o.userData.sites)?.userData.sites.length
  const plants=Object.assign(Object.create(Plants.prototype),{ground:g,trees:new Map(),keepOut:[]})
  // This uses the trunk radii in Play.refresh, preloading all traversed chunks.
  const chunks=new Set(path.map(p=>Math.floor(p.x/64)*4096+Math.floor(p.z/64)))
  let trunks=0
  for(const id of chunks) for(const o of plants.grove(Math.floor(id/4096),id%4096)) {
    for(let i=0;i<o.length;i+=9) if(o[i+8]===0){
      const h=o[i+4]
      solids.disc(o[i],o[i+2],.035*h+.06,o[i+1]-1,o[i+1]+h*.7)
      trunks++
    }
  }
  // console.log({length:path.at(-1).dist,stop:stop?.s,initial,trail:solids.list.length-initial-trunks,trunks,count})
  assert.equal(count,3)
  assert(path.at(-1).dist>205 && path.at(-1).dist<208)
  assert(path.some(p=>Math.hypot(p.x-260.091,p.z-461.669)<.01))
  for (const p of path) {
    for (const s of [-.82,0,.82]) {
      const x=p.x+s*p.width*p.nx, z=p.z+s*p.width*p.nz
      assert.ok(g.net.near(x,z,{}).gap>0)
      assert.ok(g.soil(x,z)<p.y+.05)
    }
  }
  const {hypot,min,max,abs}=Math
  const begin=g.net.snap(path[0].x,path[0].z)
  const entry={x:begin.x,z:begin.z,dist:-2}
  const waypoints=[entry,...path.filter(p=>p.dist<=path.at(-1).dist-.65)]
  function walk(name,route,run){
    const w=new Walker(g,solids)
    w.place(route[0].x,route[0].z)
    let steps=0,peak=0,climbs=0,air=0
    for(const t of route.slice(1)){
      let tick=0
      while(tick++<520){
        const dx=t.x-w.p.x,dz=t.z-w.p.z,d=hypot(dx,dz)
        if(d<(run?.29:.15))break
        w.yaw=Math.atan2(dx,-dz)
        const y=w.p.y
        w.step({y:min(1,d*3.3),run},1/120)
        peak=max(peak,abs(w.p.y-y))
        if(w.climb>0)climbs++
        if(!w.grounded)air++
        steps++
      }
      if(tick>=520){
        const blocked=[]
        solids.near(w.p.x,w.p.z,.7,o=>{if(solids.gap(o,w.p.x,w.p.z,{})<.65)blocked.push(o)})
        console.error('blocked',name,t,w.p,blocked)
        throw Error('could not reach '+t.dist)
      }
    }
    // console.log(name,{seconds:+(steps/120).toFixed(2),peak,climbs,air})
    assert.equal(climbs,0)
    assert.equal(air,0)
  }
  for(const run of [false,true]){
    walk(run?'run up':'walk up',waypoints,run)
    walk(run?'run back':'walk back',waypoints.toReversed(),run)
  }
})
