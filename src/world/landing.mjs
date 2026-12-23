import { atan2, hypot, sin, cos, rng } from '../core.mjs'
import { K } from './kit.mjs'
import { lower, taifSeats, seatSteps, A } from './bazaarPlan.mjs'

// Braced folding benches. One sits on the paving, the other on the
// two-step side platform, both looking across the landing.
function bench(m,{x,z,width:w,yaw,lift},i){
  const y=lower+lift,k=m.k.frame(x,y+.01,z,yaw)
  const teak=i?0xa77749:0xb58356, end=0x7c5435, bronze=0x533623
  const rail=(a,b,r,c=end)=>k.rod(a,b,r,c,K.bark,4)
  for(const u of [-w*.4,w*.4]){
    rail([u,.036,-.322],[u,.431,.288],.052,teak)
    rail([u,.027,.325],[u,.425,-.255],.051,teak)
    rail([u,.418,-.225],[u,.947,-.414],.049,teak)
    k.box(u,.37,.003,.063,.077,.635,end,K.wood)
    k.box(u,0,0,.064,.045,.68,teak,K.wood)
    k.rod([u-.049,.218,-.006],[u+.049,.218,-.006],.021,bronze,K.iron,9)
  }
  for(let j=0;j<4;j++)k.box(0,.435,.236-j*.139,w,.034,.125,teak,K.plank,{s:j*.631})
  for(const h of [.506,.916])k.box(0,h,-.282-(h-.507)*.348,w,.048,.051,end,K.plank)
  const n=Math.floor(w/.131)
  for(let j=0;j<n;j++){
    const u=w*((j+.5)/n-.5)
    const side=w/n*.441
    for(const q of [1,-1]){
      const t=q*.016
      k.quad([u-side,.488,-.245+t],[u+side,.488,-.245+t],[u+side,.937,-.395+t],[u-side,.937,-.395+t],
        j%4===1?0x97633c:teak,K.wood)
      k.quad([u+q*side,.488,-.261],[u+q*side,.488,-.229],[u+q*side,.937,-.379],[u+q*side,.937,-.411],end,K.wood)
    }
    for(const h of [.528,.905]){
      const z=-.222-(h-.488)*.335
      k.rod([u,h,z-.017],[u,h,z+.002],.009,bronze,K.iron)
    }
  }
  m.solids.box(x,z,w/2,.372,yaw,y-.11,y+.96)
  m.seats.push({x,z,y:y+.477,yaw,lift})
}

function gardenTree(m,x,y,z,small){
  const k=m.k.frame(x,y,z),r=rng(small?1231:1431)
  const stone=0x736c62
  if(small)k.lathe(0,-2.4,0,[[.609,0],[.611,2.42],[.001,2.42]],stone,K.rubble,18)
  const radius=small?.529:.693, n=14
  for(let row=0;row<3;row++)for(let j=0;j<n;j++){
    if(!small && j===0)continue
    const a=(j+row*.29)*Math.PI*2/n
    k.box(sin(a)*radius,.002+row*.139,cos(a)*radius,2*radius*.257,.136,.194,
      [0x766f65,0x877b6e,0x686359,0x675f56][(j+row)%4],K.rubble,{yaw:a,s:r()*2})
  }
  k.lathe(0,.015,0,[[radius-.076,0],[radius-.076,.307],[.003,.328]],0x433529,K.goods,16)
  m.solids.disc(x,z,radius+.064,y-1,y+.42)
  m.solids.disc(x,z,.2,y,y+4.18)
  for(let i=0;i<12;i++){
    const a=i*2.4,h=1.47+r()*.88,w=.89+r()*1.06,up=(small?.95:1.59)+r()*1.71
    const u=cos(a)*w,v=sin(a)*w
    k.tube([[-.06,.241,0,.137],[u*.087,.76,v*.091,.103],[u*.29,h*.8,v*.27,.076],[u*.38,h,v*.42,.067],
      [u*.55,h+up*.62,v*.68,.047],[u,h+up,v,.014]],i%3?0x715941:0x634e39,K.bark,8)
    m.courtLeaves.push([x+u,y+h+up+.1,z+v,2.61+r()*.96])
  }
}

// Woven shades, rope lashings, diagonal braces and log ends around the turn.
function lantern(m,x,z,yaw,h,power){
  const k=m.k.frame(x,lower,z,yaw), log=0x785339, rope=0xab8f60
  k.tube([[0,0,0,.108],[.013,h*.65,.008,.094],[.006,h+.09,0,.087]],log,K.bark,11)
  k.tube([[0,h,-.19,.094],[0,h+.012,.63,.085],[.016,h+.027,1.34,.084],[.016,h+.028,1.344,.001]],log,K.bark,11)
  k.rod([0,h-.67,0],[0,h,.65],.063,log,K.bark,8)
  for(let i=0;i<7;i++){
    const v=1.118+.015*i
    k.rod([.011,h+.02,v],[.011,h+.02,v+.012],.093,rope,K.goods,13)
  }
  const a=h-.514
  k.rod([0,h,1.17],[0,a+.27,1.17],.008,0x372416,K.iron,5)
  const profile=[[.204,0],[.214,.051],[.185,.149],[.112,.251],[.035,.322],[.021,.363]]
  k.lathe(0,a,1.17,profile,power?0xb68549:0x86613e,power?K.basket:K.goods,23)
  for(let i=0;i<14;i++){
    const angle=i*Math.PI/7
    k.tube(profile.map(([r,b])=>[sin(angle)*(r+.002),a+b,1.17+cos(angle)*(r+.002),.0036]),rope,K.goods,4)
  }
  if(power){
    k.lathe(0,a,1.17,[[.001,.046],[.164,.045],[.169,.07]],0xffe2bd,K.glow,16)
    m.lamp(x+1.17*sin(yaw),lower+a-.068,z+1.17*cos(yaw),power)
  }
  m.solids.disc(x,z,.104,lower,lower+h)
}
export function landing(m){
  for(const {x0,x1,z0,z1,h} of seatSteps){
    const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0
    m.k.frame(x,lower,z).box(0,-.032,0,w,.032+h,d,0x857b71,K.rubble)
    m.k.box(0,h-.036,0,w+.032,.046,d+.025,0x968d82,K.flags)
    m.solids.box(x,z,w/2,d/2,0,lower-.1,lower+h)
  }
  taifSeats.forEach((c,i)=>bench(m,c,i))
  m.courtLeaves=[]
  gardenTree(m,-17.73,lower,83.76,false)
  gardenTree(m,-11.07,A,76.77,true)
  const k=m.k.frame(0,lower,0)
  // The blind gable beside the last step and a return of exposed masonry.
  k.box(-9.46,3.75,83.24,3.87,7.34,3.61,0xb09270,K.plaster,{skip:'u'})
  k.box(-11.355,.13,83.24,.101,3.63,3.61,0xaf906d,K.plaster)
  k.box(-9.46,.13,81.48,3.86,3.63,.085,0xb09270,K.plaster)
  for(const h of [3.84,7.28,10.98])k.box(-9.46,h,83.24,3.96,.097,3.67,0xd7c8af,K.plaster)
  k.box(-11.45,.692,81.71,.089,.159,.175,0xffe2ab,K.led)
  m.lamp(-11.56,lower+.86,81.72,.64)
  k.box(-18.302,-1.9,76.08,1.713,9.38,1.45,0x605a50,K.rubble)
  m.solids.box(-18.302,76.08,.857,.725,0,lower-2,lower+7.48)
  for(let i=0;i<44;i++){
    k.box(-17.445, .169*i,76.76,.118,.156,.187+.152*sin(i*.63)**2,0x605a54,K.basalt,{s:i*.37})
  }
  // A temporary ochre fabric sheet at the garden end of the wall.
  const copper=0x98613d
  k.box(-16.485,-.29,73.10,2.87,1.29,.93,0x6c6659,K.rubble)
  m.solids.box(-16.485,73.10,1.44,.465,0,lower-.6,lower+1)
  for(const [x,h] of [[-17.88,1.995],[-15.09,1.135]]){
    k.rod([x,.68,73.45],[x,h,73.64],.043,0x533b29,K.bark)
    k.rod([x,h,73.64],[x,h+.39,72.69],.042,0x533b29,K.bark)
  }
  for(let i=0;i<10;i++){
    const a=i/10,b=(i+1)/10
    const top=(t,d)=>[-17.88+2.79*t,2.36-.85*t-.426*d-.27*sin(t*3.14)+.026*cos(d*10+t*32),72.69+.966*d]
    k.quad(top(a,0),top(a,1),top(b,1),top(b,0),copper,K.goods)
  }
  for(const [x,h] of [[-17.88,2.36],[-15.09,1.53]])k.rod([x,.5,72.74],[x,h,72.74],.057,0x634328,K.bark)
  for(const l of [[-12.82,76.61,0,3.24,1.1],[-14.36,83.36,3.13,3.13,1.08],
    [-17.26,76.73,1.47,3.21,.98],[-17.91,76.98,-.03,3.28,0],
    [-18.29,81.92,1.4,3.04,0],[-21.27,72.77,.03,3.15,.72],[-24.97,86.65,3.19,3.22,.92]])lantern(m,...l)
  for(const [x,z,y] of [[-12.24,83.77,.32],[-15.5,83.69,0]]){
    k.frame(x,lower+y,z).box(0,.2,0,.161,1.01,.148,0x70513a,K.bark)
    k.box(0,1.03,-.102,.112,.167,.086,0xffe2b9,K.led)
    m.lamp(x,lower+y+1.04,z-.21,.47)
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
    [[-14.02,86.79],[-11.36,83.79],[-11.36,80.89]],
    [[-29.14,72.66],[-14.36,72.66]],
    [[-29.14,86.79],[-14.02,86.79]],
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
    k.lathe(0,2.426,.905,[[.19,.023],[.2,.064],[.16,.226],[.084,.343],[.027,.391]],0xad8452,K.basket,20)
    k.lathe(0,2.4,.905,[[.007,0],[.062,.041],[.043,.16]],0xfddca8,K.glow)
    m.lamp(x+.905*sin(yaw),lower+2.47,z+.905*cos(yaw))
  }
  m.k.frame()
}
