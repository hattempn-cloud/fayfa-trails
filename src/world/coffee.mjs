import * as T from 'three'
import {Kit,K} from './kit.mjs'
import {C, V, hypot, min, max, atan2, rng} from '../core.mjs'
import {coffeeGarden} from './coffeeGarden.mjs'
import {coffeeSigns} from './coffeeSigns.mjs'

// The trail is a foot surface only. It doesn't extend the routable car network.
export function coffeeWalk(g,solids,material) {
  const path=g.coffee, k=new Kit(), group=new T.Group(), lamps=[]
  group.name='Khawlani coffee walk'
  const r=rng(77122), stone=C(0x8f8374), coarse=C(0xa49b8b), timber=C(0x67452a), cap=C(0xa0734e), brass=C(0x806447)
  const at=(p,offset,h)=>[p.x+p.nx*offset,p.y+h,p.z+p.nz*offset]
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i]
    k.quad(at(a,-a.width,0),at(b,-b.width,0),at(b,b.width,0),at(a,a.width,0),
      C(i%3===0?0xbcb6a9:0xbfb9ac),K.plaster,[[0,a.dist],[0,b.dist],[2,b.dist],[2,a.dist]])
    if(!(i%3))k.rod(at(a,-a.width,.002),at(a,a.width,.002),.007,stone,K.rubble,4)
    for(const s of [-1,1]) {
      const u=at(a,s*a.width,.012),v=at(b,s*b.width,.012)
      const m=at(a,s*a.width,-.01),n=at(b,s*b.width,-.01)
      const base=min(a.y,b.y,g.soil(u[0],u[2]),g.soil(v[0],v[2]))-.52
      k.quad([m[0],base,m[2]],[n[0],base,n[2]],v,u,stone,K.rubble,[[0,0],[1,0],[1,v[1]-base],[0,u[1]-base]])
      k.quad(u,v,at(b,s*(b.width-.14),.012),at(a,s*(a.width-.14),.012),coarse,K.plaster)
    }
  }
  const seatAt=[Math.floor(path.length*.4),path.length-4]
  // Painted uprights on the valley side. The uphill boundary near the
  // farm entrance has a fine wire mesh. The lamps have flat disc caps.
  const metal=C(0x787f82), pale=C(0xc5c2b8), charcoal=C(0x272c2a)
  for(const s of [-1,1]){
    let last=null,previous=-99,nextLamp=5
    for(const [i,p] of path.entries()){
      if(p.dist<3.1 || p.dist-previous<1.85&&i<path.length-1)continue
      const [x,y,z]=at(p,s*p.width,0)
      const mesh=s===-1&&p.dist<26
      const height=mesh?1.76:.99
      const yaw=atan2(p.nx,p.nz)
      k.box(x,y-.23,z,.093,height+.24,.093,mesh?metal:pale,K.iron,{yaw,s:r()})
      k.box(x,y+height,z,.106,.047,.106,metal,K.iron,{yaw})
      if(s===1&&p.dist>=nextLamp){
        nextLamp=p.dist+15
        k.lathe(x,y,z,[[.104,0],[.1,.29],[.061,.42],[.039,3.36],[.18,3.425]],charcoal,K.iron,12)
        k.lathe(x,y,z,[[.02,3.405],[.251,3.433],[.27,3.49]],C(0xffda94),K.glow,14)
        k.lathe(x,y,z,[[.303,3.473],[.316,3.55],[.22,3.596],[.005,3.62]],charcoal,K.iron,16)
        lamps.push({position:V(x,y+3.37,z),visible:true})
      }
      solids.disc(x,z,.061,y-.24,y+height+.06)
      if(last){
        for(const lift of [.27,.58,.96])
          k.rod([last.x,last.y+lift,last.z],[x,y+lift,z],lift>.9?.037:.018,metal,K.iron,7)
        if(mesh){
          k.rod([last.x,last.y+1.735,last.z],[x,y+1.735,z],.026,metal,K.iron,6)
          for(let j=0;j<16;j++) {
            const t=j/16, X=last.x+(x-last.x)*t,Y=last.y+(y-last.y)*t,Z=last.z+(z-last.z)*t
            k.rod([X,Y+.07,Z],[X,Y+1.71,Z],.0045,charcoal,K.iron,3)
            const h=.08+.104*j
            k.rod([last.x,last.y+h,last.z],[x,y+h,z],.0045,charcoal,K.iron,3)
          }
        }
        solids.wall(x,z,last.x,last.z,.047,min(y,last.y)-.25,max(y,last.y)+height)
      }
      previous=p.dist
      last={x,y,z}
    }
  }
  for(const i of seatAt){
    const p=path[i]
    const [x,y,z]=at(p,-.83,0),yaw=atan2(p.nx,p.nz)
    k.frame(x,y,z,yaw)
    for(const a of [-.68,.68])k.box(a,-.55,0,.19,1.02,.47,stone,K.rubble)
    for(const v of [-.18,0,.18])k.box(0,.45,v,1.92,.08,.153,cap,K.wood)
    for(const a of [-.65,.65])k.box(a,.46,-.22,.085,.53,.065,timber,K.wood)
    for(const h of [.69,.855])k.box(0,h,-.18,1.92,.13,.054,cap,K.wood)
    solids.box(x,z,.96,.245,yaw,y-.21,y+.98)
  }
  k.frame()
  const end=path.at(-1)
  k.rod(at(end,-end.width,.86),at(end,end.width,.86),.065,timber,K.wood)
  k.rod(at(end,-end.width,.43),at(end,end.width,.43),.037,timber,K.wood)
  const a=at(end,-end.width,0),b=at(end,end.width,0)
  k.quad(a,b,[b[0],b[1]-3,b[2]],[a[0],a[1]-3,a[2]],stone,K.rubble)
  solids.wall(a[0],a[2],b[0],b[2],.08,end.y-.25,end.y+1)
  group.add(k.mesh(material))
  coffeeSigns(g,path,group,solids)
  coffeeGarden(g,path,group)
  const m=path[path.length>>1]
  return {group,lamps,update(eye){group.visible=hypot(eye.x-m.x,eye.z-m.z)<420}}
}

