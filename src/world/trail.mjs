import line from '../../assets/world/coffee.mjs'
import {hypot,min,max,abs,clamp,mix,smooth} from '../core.mjs'
let run=0
export const path=line.map(([x,y,z],i)=>{
  const a=line[max(i-1,0)],b=line[min(i+1,line.length-1)]
  if(i)run+=hypot(x-a[0],z-a[2])
  const L=hypot(b[0]-a[0],b[2]-a[2])
  const seat=min(abs(i-Math.floor(line.length*.4)),abs(i-line.length+4))
  return {x,y,z,dist:run,nx:(a[2]-b[2])/L,nz:(b[0]-a[0])/L,width:.96+.48*(1-smooth(1,5,seat))}
})
const lowX=min(...path.map(p=>p.x))-6,highX=max(...path.map(p=>p.x))+6
const lowZ=min(...path.map(p=>p.z))-6,highZ=max(...path.map(p=>p.z))+6
export const extent={x:(lowX+highX)/2,z:(lowZ+highZ)/2,w:highX-lowX,h:highZ-lowZ}
const cells=new Map(),key=(x,z)=>Math.floor(x/8)*4096+Math.floor(z/8)
for(let i=1;i<path.length;i++){
  const p=path[i]
  for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
    const id=key(p.x+8*u,p.z+8*v)
    if(!cells.has(id))cells.set(id,[])
    cells.get(id).push(i)
  }
}
function near(x,z,result){
  if(x<lowX||x>highX||z<lowZ||z>highZ)return false
  const steps=cells.get(key(x,z))
  if(!steps)return false
  let best=100
  for (const i of steps){
    const p=path[i-1],q=path[i],dx=q.x-p.x,dz=q.z-p.z
    const t=clamp(((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz))
    const d=(x-p.x-t*dx)**2+(z-p.z-t*dz)**2
    if(d>=best)continue
    best=d
    result.width=mix(p.width,q.width,t)
    result.y=mix(p.y,q.y,t)
    result.s=mix(p.dist,q.dist,t)
    result.d=Math.sqrt(d)
    result.before=i===1 && t===0 && (x-p.x)*dx+(z-p.z)*dz<-.1
  }
  return best<36
}
export function layTrail(g,hx,hz,W,cell){
  const o={}
  g.coffee=path
  for(let j=Math.floor((lowZ+hz)/cell);j<=(highZ+hz)/cell;j++){
    for(let i=Math.floor((lowX+hx)/cell);i<=(highX+hx)/cell;i++){
      const x=i*cell-hx,z=j*cell-hz,k=i+W*j
      if(!near(x,z,o)||o.before)continue
      if(o.d<o.width+1.93)g.yard[k]=255
      // Cut a ledge into the hillside off the carriageway. Leave all
      // road vertices, their adjacent shoulder and building pads untouched.
      if(g.gap[k]<1.35||o.d>4.35)continue
      const influence=1-smooth(o.width+1.42,4.35,o.d)
      const level=o.y-.34
      g.h[k]=mix(g.h[k],min(level,max(g.h[k],level-.62)),influence)
    }
  }
  g.onTrail=(x,z)=>near(x,z,o)&&!o.before&&o.d<o.width+.045
  g.patches.push((x,z,y)=>g.onTrail(x,z)?max(y,o.y):y)
}
