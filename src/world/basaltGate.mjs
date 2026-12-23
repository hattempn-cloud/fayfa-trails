import { C, rng, sin, cos, TAU, PI, hypot, mix, min, max } from '../core.mjs'
import { A, gatePoint, gateYaw } from './bazaarPlan.mjs'
import { K } from './kit.mjs'
import { entryWalls } from './entryWalls.mjs'

// The sign has a real edge on both faces. Its artwork shares the shop atlas,
// so the Arabic lettering is opaque and gets the same shadows as the doors.
export function paintPlaque(g) {
  g.save()
  g.translate(0,1024)
  g.scale(3.2,640/180)
  const r=rng(951008)
  const bg=g.createRadialGradient(142,69,25,162,90,184)
  bg.addColorStop(0,'#412d28')
  bg.addColorStop(.78,'#35211d')
  bg.addColorStop(1,'#261916')
  g.fillStyle=bg
  g.fillRect(0,0,320,180)
  for(let i=0;i<1300;i++){
    const y=r()*184-2
    g.beginPath()
    for(let j=0;j<=50;j++) {
      const x=j*6.4
      const z=y+sin(x*.05+y*.087)*1.6+sin(x*.012-y*.12)*2.1+r()*.53
      if(j===0)g.moveTo(x,z)
      else g.lineTo(x,z)
    }
    g.strokeStyle=r()<.39?'rgba(243,183,112,.045)':'rgba(7,3,3,.062)'
    g.lineWidth=.1+r()*.65
    g.stroke()
  }
  // Hand-shaped upper word and a tightly fitted second line.
  const top=new Path2D('M138 37 Q135 42 125 44 C102 47 96 62 109 65 C126 69 151 60 155 49 Q143 55 145 45 Q147 34 154 34 C163 34 162 52 154 61 C145 73 101 87 96 66 C93 53 101 44 114 41 Q132 38 138 37 Z M150 45 Q153 41 156 46 Q151 48 150 45Z M144 26 l5 -7 6 4 -4 7 Z M154 22 l5 -7 6 4 -4 7 Z M151 71 Q167 66 175 55 C169 56 165 53 169 46 C174 37 181 42 182 47 C195 46 207 45 214 41 L218 36 Q218 41 217 46 Q213 52 204 52 L181 55 Q176 71 151 71 Z M172 49 Q176 44 178 49Z')
  function gild(shape,y0,y1){
    const gradient=g.createLinearGradient(0,y0,0,y1)
    for(const [a,c] of [[0,'#ffedb2'],[.34,'#f9cc78'],[.56,'#c99643'],[.81,'#ffdb88'],[1,'#ecc37d']])gradient.addColorStop(a,c)
    g.lineJoin='round'
    g.save()
    g.translate(1.3,4.3)
    g.shadowBlur=9;g.shadowColor='#0a0607'
    g.fillStyle='#0f090d';g.strokeStyle='#130b0b';g.lineWidth=1.6
    shape(true);shape(false)
    g.restore()
    for(const [y,color] of [[2.8,'#fce4a8'],[2.1,'#5f3723'],[.8,'#704422'],[0,gradient]]){
      g.save();g.translate(0,y)
      g.fillStyle=color
      if(y===0){g.lineWidth=.82;g.strokeStyle='#ffe8a3';shape(true)}
      shape(false);g.restore()
    }
  }
  gild(stroke=>stroke?g.stroke(top):g.fill(top,'evenodd'),19,74)
  g.direction='rtl'
  g.font='bold 80px "Arabic Typesetting","Traditional Arabic","Times New Roman",serif'
  g.textAlign='left';g.textBaseline='alphabetic'
  const text='النفيعة التراثي',bounds=g.measureText(text)
  const h=bounds.actualBoundingBoxAscent+bounds.actualBoundingBoxDescent
  g.translate(26,89)
  g.scale(268/(bounds.actualBoundingBoxLeft+bounds.actualBoundingBoxRight),62/h)
  gild(stroke=>g[stroke?'strokeText':'fillText'](text,bounds.actualBoundingBoxLeft,bounds.actualBoundingBoxAscent),0,h)
  g.restore()
}

function slab(k){
  // A continuous rolled, lobed perimeter rather than a rectangular nameplate.
  const control=[[-1.49,-.24],[-1.4,.12],[-1.17,.43],[-.92,.63],[-.58,.836],
    [-.07,.759],[.33,.826],[.54,.79],[.87,.81],[1.16,.678],[1.36,.408],
    [1.504,-.08],[1.39,-.458],[1.1,-.629],[.86,-.66],[.45,-.75],[.14,-.82],
    [-.44,-.736],[-.98,-.802],[-1.29,-.748],[-1.454,-.535]]
  const n=control.length, edge=[]
  for(let i=0;i<n;i++)for(let j=0;j<5;j++){
    const t=j/5
    edge.push([0,1].map(u=>{
      const [a,b,c,d]=[-1,0,1,2].map(o=>control[(i+n+o)%n][u])
      return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
    }))
  }
  const center=4.014, rings=[[.965,-.20],[.994,-.16],[1,.286],[.994,.333],[.978,.362],[.956,.382]]
  const skin=C(0x3b2421),dark=C(0x281918)
  for(let j=1;j<rings.length;j++){
    const at=(q,i)=>[edge[i][0]*q[0],center+edge[i][1]*q[0],q[1]]
    for(let i=0;i<edge.length;i++){
      const h=(i+1)%edge.length,a=rings[j-1],b=rings[j]
      k.quad(at(a,i),at(b,i),at(b,h),at(a,h),j===2?dark:skin,K.bark)
    }
  }
  for(const front of [true,false]){
    const [scale,z]=front?rings.at(-1):rings[0]
    const vertex=(u,v)=>k.v(u,center+v,z,0,0,front?1:-1,skin,
      .5+u/3.035,(1024+640*(.5-v/1.64))/SIGN_HEIGHT,front?K.brassSign:K.bark)
    const mid=vertex(0,0),pts=edge.map(([u,v])=>vertex(u*scale,v*scale))
    pts.forEach((v,i)=>{
      const next=pts[(i+1)%pts.length]
      k.i.push(mid,front?next:v,front?v:next)
    })
  }
}

// Uneven basalt chips laid around a core, with a fine quartz inlay.
// Generate cells in an unwrapped drum, matching both edges across the seam.
function drum(k,x,y0,y1,radius,r,white=false){
  const size=white?.047:.147, n=Math.round(TAU*radius/size),rows=Math.max(1,Math.round((y1-y0)/size))
  const du=TAU*radius/n,dv=(y1-y0)/rows
  const grid=Array.from({length:rows},()=>Array.from({length:n},()=>[r()*.73+.135,r()*.73+.135]))
  const point=(i,j)=>{
    const [a,b]=grid[j][(i+n)%n]
    return [(i+a)*du,(j+b)*dv]
  }
  k.lathe(x,0,0,[[radius-.017,y0-.03],[radius-.017,y1+.02]],white?0x746960:0x383638,K.rubble,36)
  for(let i=0;i<n;i++)for(let j=0;j<rows;j++){
    const [a,b]=point(i,j)
    let poly=[[-du*1.75,-b],[du*1.75,-b],[du*1.75,y1-y0-b],[-du*1.75,y1-y0-b]]
    for(let jj=max(0,j-2);jj<=min(rows-1,j+2);jj++)for(let ii=i-2;ii<=i+2;ii++){
      if(ii===i&&jj===j)continue
      const [u,v]=point(ii,jj),dx=u-a,dy=v-b,d=.5*(dx*dx+dy*dy)
      const out=[]
      for(let q=0;q<poly.length;q++){
        const p=poly[q],t=poly[(q+1)%poly.length]
        const f=dx*p[0]+dy*p[1]-d,g=dx*t[0]+dy*t[1]-d
        if(f<=0)out.push(p)
        if((f>0)!==(g>0))out.push([mix(p[0],t[0],f/(f-g)),mix(p[1],t[1],f/(f-g))])
      }
      poly=out
    }
    const color=white?C(0xe8dcc7).multiplyScalar(.61+.55*r()):
      C([0x524e4d,0x504d4d,0x646263,0x48474b,0x57575b,0x635e58,0x49484b][Math.floor(r()*7)])
    const rad=radius+(white?.006:.012)*(r()-.33)
    const vtx=(u,v,h,s,t)=>{
      const phi=(a+u*s)/radius,base=rad+h
      return k.v(x+cos(phi)*base,y0+b+v*s,sin(phi)*base,cos(phi),t,sin(phi),color,
        a+u*s,(b+v*s)+x, K.basalt)
    }
    const cap=vtx(0,0,.003,1,0)
    const outer=poly.map(([u,v])=>vtx(u,v,-.042,1,0))
    const inner=poly.map(([u,v])=>vtx(u,v,0,white?.9:.94,r()*.24-.12))
    for(let q=0;q<poly.length;q++){
      const next=(q+1)%poly.length
      k.i.push(cap,inner[next],inner[q],inner[q],inner[next],outer[next],inner[q],outer[next],outer[q])
    }
  }
}

function column(k,x,r) {
  const cap=0x48413e, band=0xffe4ba
  drum(k,x,-.07,1.04,.47,r)
  drum(k,x,1.04,1.14,.483,r,true)
  drum(k,x,1.15,4.22,.354,r)
  drum(k,x,4.23,4.414,.372,r,true)
  for(const [y,rad] of [[1.019,.489],[1.15,.488],[4.205,.383],[4.435,.386]]){
    k.lathe(x,y,0,[[rad-.036,-.025],[rad,-.012],[rad,.014],[rad-.035,.035]],cap,K.iron,40)
    // A diffuser set under each band of pale stone. The upper trim
    // stays dark, so the two narrow rings remain legible after bloom.
    if(y<1.1 || (y>4 && y<4.3))
      k.lathe(x,y,0,[[rad-.009,-.017],[rad+.003,-.011],[rad+.003,.01],[rad-.006,.016]],band,K.led,40)
  }
  k.lathe(x,1.16,0,[[.46,-.035],[.473,.025],[.42,.065],[.347,.069]],cap,K.rubble,40)
  // Paired small uplights rest on the projecting stone base.
  for(const side of [-1,1]){
    const u=x+side*.153
    k.box(u,1.218,.389,.048,.044,.048,0x252632,K.iron)
    k.box(u,1.256,.389,.097,.056,.072,0x212129,K.iron,{yaw:side*.33})
    k.box(u,1.314,.389,.078,.006,.054,0xffdfaa,K.led,{yaw:side*.33})
  }
  k.lathe(x,4.43,0,[[.367,-.01],[.367,.089],[.338,.115],[.001,.115]],cap,K.basalt,40)
}

function pot(k,x,y,z,r){
  const plaster=0xe1d8c8
  k.lathe(x,y,z,[[.18,0],[.203,.014],[.26,.335],[.267,.37],[.285,.38],[.287,.43],[.25,.44],[.23,.38],[.001,.35]],plaster,K.plaster,36)
  for(let j=0;j<36;j++){
    const c=cos(j*TAU/36),s=sin(j*TAU/36)
    k.rod([x+.201*c,y+.025,z+.201*s],[x+.261*c,y+.37,z+.261*s],.009,0xe9dccb,K.plaster,5)
  }
  k.lathe(x,y,z,[[.241,.399],[.001,.401]],0x463327,K.bark,28)
  for(let i=0;i<11;i++){
    const a=2.4*i,dx=cos(a),dz=sin(a),h=.57+.28*r(),len=.14+.12*r()
    k.rod([x,y+.4,z],[x+dx*len*.4,y+h,z+dz*len*.4],.009,0x897d39,K.leaf,5)
    const p=[x+dx*len*.4,y+h-.05,z+dz*len*.4],tip=[x+dx*len,y+h+.09+r()*.15,z+dz*len]
    const mid=[x+dx*len*.8,y+h+.1,z+dz*len*.8], shade=C(i%2?0x6f802a:0x465d1d)
    for(const e of [-1,1])k.quad(p,[mid[0]+e*dz*.043,mid[1]-.025,mid[2]-e*dx*.043],tip,mid,shade,K.leaf)
  }
}

export function basaltGate(m,signUv) {
  const [X,Z]=gatePoint(0,0), k=m.k.frame(X,A,Z,gateYaw),r=rng(30871)
  for(const e of [-1,1]){
    column(k,e*2.06,r)
    m.solids.disc(...gatePoint(e*2.06,0),.48,A-.2,A+4.56)
  }
  k.box(0,3.42,0,4.05,.612,.35,0x35231e,K.bark,{skip:'u'})
  for(const e of [-1,1])k.box(0,3.44,.17*e,3.78,.038,.041,0x382522,K.bark)
  slab(k)
  pot(k,1.88,.048,.785,r)
  m.solids.disc(...gatePoint(1.88,.785),.268,A-.2,A+.43)
  entryWalls(m,k,r,signUv)
}

export const SIGN_HEIGHT = 3200
