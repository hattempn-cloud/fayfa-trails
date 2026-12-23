import * as T from 'three'
import { K } from './kit.mjs'
import { A,tree,terrace,flight,inPoly } from './bazaarPlan.mjs'
import { C,cos,sin,PI } from '../core.mjs'
// Market interpretation. All heights are relative to the tree-side passage.
// A walker can follow the passage underneath or take the stairs onto the roof.
export function courtyard(m,uv) {
  const k=m.k.frame(0,A,0), h=tree.y-A
  const wood=C(0x7a553c), trim=C(0xa5815f), dark=C(0x292625), white=C(0xe4d8be)
  const stone=C(0x86786b), pale=C(0xa9a197), frames=[]
  const {x,w,z,n,run}=flight
  const last=z+run, start=x-w/2, end=x+w/2
  const rise=h/n, tread=run/n
  for(let i=0;i<n;i++){
    const top=(i+1)*rise
    k.box(x,-.35,z+(i+.5)*tread,w,top+.35,tread+.003,stone,K.rubble,{s:-i*tread})
    k.box(x,top-.055,z+(i+.5)*tread-.01,w+.015,.056,tread+.018,pale,K.plaster)
  }
  k.box(x,-.36,last+.48,w,h+.36,.96,stone,K.rubble)
  k.box(x,h-.08,last+.48,w,.08,.96,pale,K.flags)
  for(const X of [start,end]){
    const len=X===start ? n-4 : n
    k.rod([X,.89,z],[X,.89+rise*len,z+tread*len],.047,wood,K.wood)
    for(let j=0;j<=len;j+=2){
      const a=tread*j+z, Y=rise*j
      k.rod([X,Y-.01,a],[X,Y+.89,a],.026,dark,K.iron)
    }
    m.solids.wall(X,z,X,z+len*tread,.055,A-.3,tree.y+.92)
  }
  // The floor height of the upper deck only applies to walkers arriving
  // at its level. Ground-floor doors beneath it retain their own floors.
  m.ground.patches.push((u,v,y,from)=>{
    if(u < -6.5 || u > end+.01 || v < z || v > last+.97) return y
    if(u>=start) return Math.max(y,A+rise*Math.min(n,1+Math.floor((v-z)/tread)))
    if(Number.isFinite(from) && from>=tree.y-.38 && inPoly(u,v,terrace))return Math.max(y,tree.y)
    return y
  })
  // A cutout in both faces of the deck around the trunk from below.
  const opening=Array.from({length:24},(_,i)=>{
    const a=i*PI/12, r=1.38+.038*cos(6*a)
    return [tree.x+cos(a)*r,tree.z+sin(a)*r]
  })
  const ring=p=>p.map(([a,b])=>new T.Vector2(a,b))
  const faces=T.ShapeUtils.triangulateShape(ring(terrace),[ring(opening)])
  const both=terrace.concat(opening)
  const top=both.map(([a,b])=>k.v(a,h,b,0,1,0,trim,a,b,K.wood))
  const bottom=both.map(([a,b])=>k.v(a,h-.36,b,0,-1,0,pale,a,b,K.plaster))
  for(const [i,j,l] of faces)k.i.push(top[i],top[l],top[j],bottom[i],bottom[j],bottom[l])
  for(const [i,[a,b]] of opening.entries()){
    const [c,d]=opening[(i+1)%opening.length]
    k.quad([a,h-.36,b],[c,h-.36,d],[c,h,d],[a,h,b],wood,K.wood)
  }
  function fence(ax,az,bx,bz){
    const len=Math.hypot(bx-ax,bz-az), count=Math.ceil(len/1.35)
    const dx=(bx-ax)/count,dz=(bz-az)/count
    k.rod([ax,h+1,az],[bx,h+1,bz],.062,wood,K.wood,8)
    k.rod([ax,h+.14,az],[bx,h+.14,bz],.042,wood,K.wood)
    for(let i=0;i<=count;i++) {
      const X=ax+dx*i, Z=az+dz*i
      k.box(X,h-.05,Z,.105,1.09,.105,wood,K.wood)
      if(i===count)continue
      const lo=tree.y+.14,hi=tree.y+1
      const a=[X,lo,Z],b=[X+dx,lo,Z+dz],c=[X+dx,hi,Z+dz],d=[X,hi,Z]
      frames.push(...a,...b,...c,...c,...d,...a)
    }
    m.solids.wall(ax,az,bx,bz,.07,tree.y-.14,tree.y+1.04)
  }
  for(let i=0;i<terrace.length;i++) {
    const j=(i+1)%terrace.length
    const [a,b]=terrace[i],[c,d]=terrace[j]
    k.quad([a,h-.36,b],[c,h-.36,d],[c,h,d],[a,h,b],wood,K.wood)
    if(i!==4) fence(a,b,c,d)
  }
  fence(start,last+.81,end,last+.81)
  fence(end,last-.16,end,last+.81)
  // Supports are clear of the three open doorways.
  for(const [a,b] of [[-5.85,82.19],[-5.53,86.42],[2.7,81.2],[2.68,86.23],[-2.42,81.2]]){
    k.box(a,-.42,b,.27,h+.13,.27,wood,K.wood)
    k.box(a,-.2,b,.39,.58,.39,stone,K.rubble)
    m.solids.box(a,b,.15,.15,0,A-.45,tree.y-.28)
  }
  // Talqah coffee counter in the stone plinth under the old fig.
  k.frame(-1.33,A,82.45,PI)
  k.box(0,-.32,.34,4.8,3.83,.77,stone,K.rubble)
  k.box(0,1.03,.752,3.95,1.48,.11,dark,K.iron)
  for(const v of [-2.02,-1.19,1.19,2.02]) k.box(v,.97,.84,.115,1.61,.18,trim,K.wood)
  for(const q of [1.04,2.46]) k.box(0,q,.87,4.32,.105,.36,wood,K.wood)
  for(let j=0;j<5;j++)
    k.lathe(-1.7+j*.19,1.15,.93,[[.057,0],[.085,.16],[.05,.22],[.034,.27]],white,K.goods,10)
  k.box(0,2.65,.79,3.04,.48,.15,wood,K.wood)
  k.quad([-1.45,2.7,.88],[1.45,2.7,.88],[1.45,3.07,.88],[-1.45,3.07,.88],white,K.sign,uv(768,128))
  m.solids.box(-1.33,82.11,2.4,.48,0,A-.5,tree.y-.26)
  const base=tree.base
  k.frame(0,base.y,0)
  k.lathe(base.x,-.18,base.z,[[1.44,0],[1.26,.24],[.01,.37]],C(0x62523f),K.mud,16)
  for(let i=0;i<15;i++){
    const a=i*PI*2/15
    k.box(base.x+cos(a)*1.24,-.11,base.z+sin(a)*1.06,.47,.23+.19*sin(a*7)**2,.47,stone,K.rubble,{yaw:-a})
  }
  m.solids.disc(base.x,base.z,1.31,base.y-.6,tree.y-.25)
  k.frame(0,tree.y,0)
  // Two shaded cafe tables and folding timber chairs.
  for(const [u,v] of [[-4.64,83.64],[1.61,82.23]]){
    k.lathe(u,0,v,[[.22,0],[.05,.07],[.044,.69],[.415,.696],[.42,.74],[.001,.74]],dark,K.iron,20)
    m.solids.disc(u,v,.42,tree.y-.09,tree.y+.75)
    for(const d of [-1,1]){
      k.box(u,.42,v+d*.79,.44,.062,.42,wood,K.wood)
      for(const X of [u-.18,u+.18]) {
        k.rod([X,0,v+d*.61],[X,.49,v+d*.98],.026,wood,K.wood)
        k.rod([X,0,v+d*.98],[X,.49,v+d*.61],.026,wood,K.wood)
        k.rod([X,.44,v+d*.97],[X,.87,v+d*1.04],.028,wood,K.wood)
      }
      k.box(u,.71,v+d*1.02,.44,.13,.049,trim,K.wood)
      m.solids.box(u,v+d*.79,.2,.18,0,tree.y-.08,tree.y+.8)
      k.lathe(u+.12*d,.74,v,[[.026,0],[.04,.059],[.031,.06]],white,K.goods,9)
    }
  }
  if(m.group){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(frames,3))
    const glass=new T.Mesh(g,new T.MeshBasicMaterial({color:0x8ebcb9,transparent:true,opacity:.26,depthWrite:false,side:T.DoubleSide}))
    m.group.add(glass)
  }
}

