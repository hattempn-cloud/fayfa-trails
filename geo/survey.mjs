// Run from the project root. Geometry is measured in metres in the game's frame.
import fs from 'node:fs'
import { Ground, HX, HZ } from '../src/world/ground.mjs'
import { unpackWorld } from '../src/world/pack.mjs'
import { toLocal, KX, KZ, LAT0, LON0, landmarks } from '../src/world/geo.mjs'
import { gateSteps, plan, stairSteps, taif, taifSeats, seatSteps, sideRamp, tree, terrace, flight } from '../src/world/bazaarPlan.mjs'
import { parkFor, parkHeight } from '../src/world/parks.mjs'
const preview = process.argv.includes('--preview')
const ground = new Ground(await unpackWorld(fs.readFileSync('assets/world/fayfa.bin')), { atlas: preview, original: !preview })
const n=ground.net
const roads=n.edges.map(e=>[e.cls,e.half,Array.from({length:e.to-e.from+1},(_,k)=>{
 const i=e.from+k
 return [n.x[i],n.z[i],n.y[i]]
})])
const homes=ground.homes.map(h=>({...h,slope:ground.slope(h.x,h.z),
  ...(ground.atlas && parkFor(h) ? {park:parkFor(h),height:parkHeight(h)} : {})}))
const mesh = {KX,KZ,LAT0,LON0,roads,homes,shops:plan.shops,landmarks:landmarks.map(q=>({ ...toLocal(q.lat,q.lon),name:q.en })) }
if(preview) {
  mesh.coffee=ground.coffee
  mesh.market = {
    lanes: plan.lanes,
    squares: plan.squares,
    stairs: [...plan.stairs,gateSteps].map(s => ({ ...s, ...stairSteps(s) })),
    taif: { ...taif, outline: plan.corners(taif), height: 9.5 },
    taifSeats, seatSteps, sideRamp, tree, terrace, flight,
  }
  const step=8, heights=[],masks=[]
  for(let z=-HZ;z<=HZ;z+=step)for(let x=-HX;x<=HX;x+=step) {
    heights.push(Math.round(ground.soil(x,z)*100)/100)
    masks.push([0,1,2].map(c=>Math.round(ground.softAt(x,z,c)*255)))
  }
  mesh.grid={step,hx:HX,hz:HZ,heights,masks}
}
fs.writeFileSync(process.argv[2],JSON.stringify(mesh))
console.log({homes:homes.length,OSM:homes.filter(h=>h.source==='OSM').length,GBA:homes.filter(h=>h.source==='GBA').length,km:n.total/1000,points:n.x.length})

