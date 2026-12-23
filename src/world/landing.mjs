import { atan2, hypot, sin, cos, rng } from '../core.mjs'
import { K } from './kit.mjs'
import { lower, taifSeats } from './bazaarPlan.mjs'

// Two freestanding timber armchairs on the landing, beyond the last step.
function chair(m, {x,z,yaw}, i){
  const k=m.k.frame(x,lower+.012,z,yaw)
  const teak=i ? 0x865333 : 0x945a37, dark=0x593322, bolt=0x3c3024
  for(const e of [-1,1]){
    const u=e*.346
    k.box(u,.002,.292,.069,.683,.071,dark,K.wood)
    k.rod([u,0,-.274],[u,1.033,-.378],.054,dark,K.bark,8)
    k.box(u,.673,-.009,.107,.059,.79,teak,K.wood)
    k.box(u,.361,-.006,.058,.084,.662,dark,K.wood)
    k.rod([u,.14,-.27],[u,.14,.284],.024,teak,K.bark)
    k.box(.0,.367,e*.277,.66,.084,.056,dark,K.wood)
    k.box(.0,.39,e*.283,.629,.033,.066,teak,K.wood)
    for(const y of [.399,.65])k.rod([u,y,.318],[u,y,.342],.013,bolt,K.iron)
  }
  for(let j=-3;j<=3;j++){
    const u=.09*j
    k.box(u,.453,.006,.081,.042,.654,teak,K.wood,{s:j*.73})
    k.rod([u,.49,-.29],[u,.963,-.351],.028,teak,K.bark,8)
    for(const v of [-.262,.274])k.lathe(u,.495,v,[[.006,0],[.006,.003],[.001,.004]],bolt,K.iron,6)
  }
  k.box(0,.925,-.358,.754,.116,.072,teak,K.wood)
  k.box(0,1.037,-.358,.784,.026,.078,dark,K.wood)
  k.box(0,.525,-.312,.682,.069,.074,dark,K.wood)
  m.solids.box(x,z,.391,.386,yaw,lower-.14,lower+1.059)
  m.seats.push({x,z,y:lower+.51,yaw})
}
export function landing(m){
  taifSeats.forEach((c,i)=>chair(m,c,i))
  // Slender courtyard tree behind the two chairs. Its crown uses the same
  // leaf instances as the fig, but starts lower and stays clear of the door.
  const treeX=-17.91,treeZ=83.72
  const k=m.k.frame(treeX,lower,treeZ),r=rng(1431)
  m.courtLeaves=[]
  k.lathe(0,-.065,0,[[.513,0],[.541,.396],[.555,.429],[.555,.481],[.424,.481],[.421,.369]],0x726457,K.rubble,16)
  k.lathe(0,.34,0,[[.422,0],[.423,.034],[.003,.055]],0x44362a,K.goods,16)
  m.solids.disc(treeX,treeZ,.54,lower-.12,lower+.48)
  m.solids.disc(treeX,treeZ,.208,lower,lower+4.18)
  k.tube([[0,.31,0,.194],[-.1,1.1,0,.146],[0,2.04,.074,.133],[-.187,3.41,0,.087],[0,4.7,.149,.067]],0x6c5541,K.bark,9)
  for(let i=0;i<10;i++){
    const a=i*2.4, h=2.16+r()*.95, w=.91+r()*1.16, up=1.27+r()*2.48
    const u=cos(a)*w,v=sin(a)*w
    k.tube([[-.12,h,0,.085],[u*.34,h+.59,v*.32,.061],[u*.62,h+up*.8,v*.8,.038],[u,h+up,v,.016]],0x654d37,K.bark)
    m.courtLeaves.push([treeX+u,lower+h+up+.1,treeZ+v,2.04+r()*.74])
  }
  // Follow the path edges with low slate walls. The mitred outer corner
  // joins the two straight sections without projecting into the walking line.
  const curb=(a,b,height=.57)=>{
    const [x,z]=a,[u,v]=b,len=hypot(u-x,v-z)
    const k=m.k.frame(x,lower,z,atan2(-(v-z),u-x))
    k.box(len/2,-2.5,0,len+.064,2.5+height,.291,0x69645c,K.rubble)
    const n=Math.ceil(len/.76),w=len/n
    for(let i=0;i<n;i++)k.box((i+.5)*w,height,0,w-.009,.068,.363,
      [0xa49882,0xa59582,0x9b9286][i%3],K.plaster,{s:i*1.83})
    m.solids.wall(x,z,u,v,.164,lower-.5,lower+height+.07)
  }
  for(const points of [
    [[-14.42,72.69],[-11.86,76.86],[-11.86,77.41]],
    [[-14.02,86.79],[-11.86,81.6],[-11.86,80.79]],
    [[-29.14,72.69],[-29.14,78.76],[-34.53,83.56],[-39.25,83.56]],
    [[-29.14,86.74],[-29.14,83.71],[-33.17,87.14],[-39.25,87.14]]
  ])for(let j=1;j<points.length;j++)curb(points[j-1],points[j],j===1?.695:.563)
  // Small woven lantern on the edge of the passage. The log pergola
  // carries the two over the last stretch before the lookout.
  for(const [x,z,yaw] of [[-29.11,78.69,-.22]]){
    const k=m.k.frame(x,lower,z,yaw)
    k.rod([0,.4,0],[.014,3.27,0],.086,0x714329,K.bark,9,.068)
    k.rod([0,3.078,-.18],[.013,3.123,1.16],.075,0x72472b,K.bark,8)
    k.rod([0,2.51,0],[0,3.07,.59],.051,0x66452b,K.bark,8)
    k.rod([0,3.07,.905],[0,2.82,.905],.012,0x251e19,K.iron)
    k.lathe(0,2.426,.905,[[.19,.023],[.2,.064],[.16,.226],[.084,.343],[.027,.391]],0xad8452,K.weave,20)
    k.lathe(0,2.4,.905,[[.007,0],[.062,.041],[.043,.16]],0xfddca8,K.glow)
    m.lamp(x+.905*sin(yaw),lower+2.47,z+.905*cos(yaw))
  }
  m.k.frame()
}
