import * as T from 'three'
import { K } from './kit.mjs'
import { A,tree,terrace,flight,inPoly } from './bazaarPlan.mjs'
import { C,cos,sin,PI,rng } from '../core.mjs'
// One strip on the market atlas. The illuminated lettering, the cup wrap,
// and the two small till displays use different sections of the same strip.
export function paintTalqa(g) {
  const r=rng(90712)
  g.save()
  g.fillStyle='#292721'
  g.fillRect(0,0,1024,128)
  for(let i=0;i<1250;i++){
    const x=r()*628,y=r()*128
    g.fillStyle=r()<.5?'rgba(0,0,0,.18)':'rgba(232,199,155,.07)'
    g.fillRect(x,y,4+r()*18,.9+r()*2)
  }
  g.save()
  g.beginPath()
  g.rect(0,0,630,128)
  g.clip()
  g.scale(1.76,1)
  const canopy=[[39,75,17],[48,60,21],[65,48,22],[79,39,17],[95,34,19],
    [109,36,18],[126,46,17],[139,55,18],[147,64,16],[78,63,26],[113,59,23]]
  g.shadowColor='#fff6a8'
  g.shadowBlur=13
  g.fillStyle='#fffef1'
  g.beginPath()
  for(const [x,y,a] of canopy){
    g.moveTo(x+a,y)
    g.arc(x,y,a,0,2*PI)
  }
  g.fill()
  g.lineCap='round'
  for(const [x,y,w] of [[91,53,13],[55,66,6],[73,69,7],[129,63,8],[115,66,6]]){
    g.strokeStyle='#fffdec'
    g.lineWidth=w
    g.beginPath()
    g.moveTo(91,102)
    g.quadraticCurveTo(94,78,x,y)
    g.stroke()
  }
  g.beginPath()
  g.ellipse(92,105,18,3.5,0,0,PI*2)
  g.fill()
  g.shadowBlur=0
  g.fillStyle='#e4d9c0'
  for(const [x,y,a] of canopy)for(let j=0;j<28;j++){
    const angle=r()*PI*2, off=r()*(a-2)
    g.beginPath()
    g.ellipse(x+cos(angle)*off,y+sin(angle)*off,1+r()*2.3,1.3,angle,0,PI*2)
    g.fill()
  }
  g.direction='rtl'
  g.font='850 90px Cairo,sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  g.lineJoin='round'
  g.shadowBlur=16
  g.strokeStyle='#fffbd8'
  g.lineWidth=7
  g.strokeText('تالقة',256,64,158)
  g.shadowBlur=0
  g.fillStyle='#0a3625'
  g.fillText('تالقة',256,64,158)
  g.restore()

  // A little elevation of the cafe and fig printed round the paper cup.
  g.fillStyle='#eee3ce'
  g.fillRect(636,0,238,128)
  for(let j=0;j<7;j++){
    const x=636+j*34
    g.fillStyle=['#a27f5b','#c4a479','#9f6644'][j%3]
    g.fillRect(x,23+r()*16,34,101)
    g.fillStyle='#533721'
    g.fillRect(x+6,75,22,44)
    g.fillRect(x+9,43,16,12)
  }
  g.fillStyle='#62432e'
  g.fillRect(796,21,7,51)
  for(let j=0;j<130;j++){
    g.fillStyle=r()>.5?'#315133':'#70854b'
    g.beginPath()
    g.arc(802+r()*66-33,22+r()*32-16,r()*6+2,0,PI*2)
    g.fill()
  }
  g.fillStyle='#f3e2c8'
  g.fillRect(636,50,238,31)
  g.textAlign='center'
  g.textBaseline='middle'
  g.direction='ltr'
  g.fillStyle='#2b211b'
  g.font='bold 18px Georgia,serif'
  g.fillText('T A L G A',755,61)
  g.font='bold 9px Georgia,serif'
  g.fillText('C A F E',755,74)
  g.fillStyle='#7fd9ed'
  g.fillRect(877,0,147,64)
  g.fillStyle='#064a6d'
  g.font='bold 19px Cairo,sans-serif'
  g.fillText('تالقة',951,31)
  g.fillStyle='#eee3ce'
  g.fillRect(877,65,147,63)
  g.fillStyle='#342920'
  for(let i=0;i<9;i++){
    g.fillRect(940,72+i*5,26+44*r(),2)
    for(let j=0;j<9;j++)if(r()<.5)g.fillRect(890+j*5,73+i*5,5,5)
  }
  g.restore()
}

function strip(uv,x0,y0,x1,y1) {
  const v=uv(768,128)
  const y=t=>v[2][1]+t*(v[0][1]-v[2][1])/128
  return [[x0/1024,y(y1)],[x1/1024,y(y1)],[x1/1024,y(y0)],[x0/1024,y(y0)]]
}

function paperCup(k,uv,x,y,z) {
  const paper=0xfff0df
  k.lathe(x,y,z,[[.031,0],[.032,.007],[.045,.111],[.047,.114],
    [.047,.117],[.044,.118],[.042,.115],[.039,.089]],paper,K.goods,24)
  k.lathe(x,y,z,[[.001,.09],[.04,.09]],0x41251a,K.goods,24)
  for(let i=0;i<24;i++){
    const p=(j,h,r)=>[x+sin(j*PI/12)*r,y+h,z+cos(j*PI/12)*r]
    const t=(i+6)%12
    k.quad(p(i,.011,.0333),p(i+1,.011,.0333),p(i+1,.108,.0459),p(i,.108,.0459),
      paper,K.sign,strip(uv,638+t*19.4,2,638+(t+1)*19.4,125))
  }
}

function talqaCafe(m,uv) {
  const x=.289,z=81.83,h=tree.y-A-.36
  const k=m.k.frame(x,A,z,PI)
  const slate=0x65645f, beam=0x67422a, cedar=0xa3754b, iron=0x2b2523
  const white=0xe3decd, brass=0xae7a42, cream=0xefdbbc
  const solid=(u,v,w,d,top=h)=>m.solids.box(x-u,z-v,w/2,d/2,0,A-.38,A+top)
  // The stairs remain open on the left. The tree grows directly behind the
  // angled service wall. Visitors can step inside between the two doors.
  for(const e of [-1,1]){
    k.box(e*1.185,-.31,-.261,.717,h+.32,.66,slate,K.rubble,{s:e*4})
    solid(e*1.185,-.26,.717,.674)
    k.box(e*.837,.023,-.155,.102,2.335,.523,beam,K.wood)
    k.box(e*.765,.11,-.695,.112,2.195,.97,cream,K.plaster)
    solid(e*.792,-.733,.135,.881)
    // Brown metal shutters folded back over the jambs.
    const angle=-e*.268
    k.box(e*1.032,.108,.166,.433,2.16,.049,0xa66235,K.goods,{yaw:angle})
    for(const edge of [-1,1]){
      const u=e*1.032+.199*edge*cos(angle),v=.194-.199*edge*sin(angle)
      k.box(u,.111,v,.028,2.154,.026,beam,K.iron,{yaw:angle})
    }
    for(const Y of [.297,1.16,2.067]){
      k.box(e*1.21,Y,.267,.122,.031,.031,beam,K.iron,{yaw:angle})
      k.rod([e*1.258,Y-.044,.281],[e*1.258,Y+.111,.281],.014,brass,K.iron)
    }
    solid(e*1.034,.177,.442,.215,2.28)
    // Meter cabinets with narrow glazed readouts, hinges and hazard decals.
    const u=e*1.422
    k.box(u,.918,.157,.199,.892,.176,0xc4c4bc,K.goods)
    k.box(u,1.026,.251,.151,.723,.025,white,K.goods)
    k.box(u,1.296,.27,.108,.168,.016,iron,K.iron)
    k.box(u,1.395,.282,.075,.029,.014,0x8eac90,K.goods)
    k.box(u,1.072,.272,.092,.083,.018,0xe4ac2b,K.goods)
    k.box(u,1.093,.285,.02,.045,.012,iron,K.iron)
    k.tube([[u,1.802,.16,.014],[u,2.451,.16,.014],[u+e*.081,2.53,.142,.014],
      [u+e*.081,3.263,.142,.014]],iron,K.iron,6)
  }
  k.box(0,2.301,-.23,3.118,h-2.297,.619,slate,K.rubble,{skip:'u'})
  k.box(0,2.262,.053,1.85,.151,.224,beam,K.wood,{skip:'u'})
  k.box(0,2.239,.096,1.782,.057,.179,0x452b20,K.wood,{skip:'u'})
  k.box(0,.013,-.352,1.54,.126,1.625,0xb9a998,K.flags)
  solid(0,-.352,1.54,1.625,.139)
  k.box(0,.12,-1.112,1.541,2.276,.145,cream,K.plaster)
  solid(0,-1.112,1.541,.145)
  k.box(0,2.312,-.723,1.512,.153,1.041,white,K.plaster,{skip:'u'})
  k.box(.174,.123,-1.003,.094,2.222,.118,beam,K.bark)
  k.box(-.432,1.28,-1.018,.22,.281,.052,0x9f7953,K.wood)
  k.box(-.432,1.297,-.988,.189,.251,.018,white,K.plaster)
  k.box(.467,.147,-.884,.451,.842,.309,0xb9926f,K.wood)
  k.box(.467,.986,-.884,.496,.054,.36,white,K.plaster)
  solid(.467,-.884,.496,.352,1.04)
  for(const [u,v] of [[-.359,-.741],[.366,-.741]]){
    k.lathe(u,2.273,v,[[.001,0],[.055,.005],[.054,.063]],0xffddb0,K.glow,10)
    m.lamp(x-u,A+2.214,z-v)
  }

  // Warm backlighting behind dark green lettering and the old fig emblem.
  k.box(0,2.525,.093,2.443,.814,.08,0x302b26,K.basalt,{skip:'u'})
  k.quad([-1.204,2.539,.141],[1.204,2.539,.141],[1.204,3.328,.141],[-1.204,3.328,.141],
    white,K.litSign,strip(uv,2,1,628,127))
  k.quad([-1.526,3.342,.101],[1.526,3.342,.101],[1.526,3.48,.101],[-1.526,3.48,.101],
    white,K.frieze,[[0,1],[4.42,1],[4.42,0],[0,0]])
  m.lamp(x,A+2.861,z-.421)

  // Point of sale. A small decorated drum supports the slab, with a second
  // pair of legs, a tilted display, the drawer, receipt roll and cable.
  const u=1.423
  k.lathe(u,.002,.521,[[.249,0],[.262,.039],[.195,.771],[.203,.919]],beam,K.bark,16)
  k.lathe(u,.71,.521,[[.21,0],[.212,.138]],0xa44421,K.cloth,16)
  for(let i=0;i<12;i++){
    const a=i*PI/6
    const corner=(t,h)=>[u+sin(t)*.216,h,.521+cos(t)*.216]
    k.quad(corner(a-.165,.782),corner(a,.736),corner(a+.165,.782),
      corner(a,.83),0x4b211c,K.cloth)
  }
  for(const v of [.342,.684])k.box(1.921,.015,v,.063,.967,.063,iron,K.iron)
  k.box(u,.929,.515,1.312,.066,.561,0x724122,K.wood,{skip:'u'})
  solid(u,.515,1.312,.561,1.017)
  k.box(1.278,.997,.506,.52,.139,.343,0x1e1e21,K.goods)
  k.box(1.278,1.037,.682,.461,.049,.013,0x534844,K.iron)
  k.box(1.246,1.132,.409,.069,.293,.072,iron,K.iron)
  k.box(1.246,1.333,.361,.461,.319,.047,iron,K.goods)
  k.quad([1.012,1.331,.449],[1.48,1.331,.449],[1.48,1.649,.384],
    [1.012,1.649,.384],iron,K.goods)
  for(const edge of [1.012,1.48])
    k.quad([edge,1.331,.385],[edge,1.331,.449],[edge,1.649,.384],[edge,1.649,.381],iron,K.goods)
  k.quad([1.031,1.348,.451],[1.461,1.348,.451],[1.461,1.633,.393],[1.031,1.633,.393],
    0xfff9ff,K.litSign,strip(uv,879,1,1022,62))
  k.box(1.75,1,.612,.319,.291,.022,white,K.goods)
  k.quad([1.597,1.012,.638],[1.904,1.012,.638],[1.904,1.274,.638],[1.597,1.274,.638],
    white,K.sign,strip(uv,879,67,1022,126))
  k.box(.918,1,.541,.144,.119,.14,iron,K.goods)
  k.rod([.865,1.116,.539],[.969,1.116,.539],.047,white,K.goods,9)
  k.tube([[.929,1.034,.602,.008],[.873,1.024,.796,.008],[.854,.816,.809,.008],
    [.926,.209,.681,.008],[1.108,.027,.48,.008]],iron,K.iron,5)
  k.lathe(1.854,1,.336,[[.056,0],[.087,.089],[.046,.162],[.055,.188]],0xb26a46,K.goods,9)
  for(let j=0;j<8;j++){
    const a=j*PI/4
    k.rod([1.854,1.142,.336],[1.854+cos(a)*.096,1.308+.085*sin(a*3),.336+sin(a)*.092],
      .028,0x365427,K.leaf,5,.004)
  }
  // Slatted bench under a woven pendant by the shutter.
  const center=-1.929
  for(const e of [-1,1]){
    const a=center+.624*e
    k.rod([a,.001,.253],[a,.475,.351],.055,beam,K.wood,6)
    k.rod([a,.001,.728],[a,.475,.608],.055,beam,K.wood,6)
    k.rod([a,.327,.353],[a,.996,.20],.039,beam,K.wood,6)
    k.box(a,.343,.487,.088,.071,.517,beam,K.wood)
  }
  for(let j=0;j<4;j++)
    k.box(center,.411,.313+.124*j,1.622,.061,.114,cedar,K.wood,{s:j*.568})
  for(let j=-6;j<=6;j++){
    const a=center+.115*j
    k.rod([a,.468,.341],[a,.885,.246],.062,j%3?0x8b5e3d:cedar,K.wood,4,.061)
  }
  for(const j of [0,1])k.box(center,.469+.436*j,.316-.109*j,1.583,.078,.099,cedar,K.wood)
  solid(center,.479,1.621,.535,.991)
  k.box(-2.02,-.172,-.253,.963,h+.18,.641,0xb8a178,K.rubble)
  solid(-2.02,-.253,.963,.641)
  k.rod([-2.294,2.904,-.21],[-2.294,2.904,.686],.078,beam,K.bark,10)
  k.rod([-2.294,2.338,.043],[-2.294,2.887,.486],.065,cedar,K.bark,8)
  k.rod([-2.294,2.403,.546],[-2.294,2.942,.546],.012,iron,K.iron)
  k.lathe(-2.294,2.177,.546,[[.208,0],[.221,.053],[.145,.213],[.055,.307],[.037,.359]],
    0xbd8754,K.weave,16)
  k.lathe(-2.294,2.172,.546,[[.002,0],[.176,.012],[.194,.041]],0xffd194,K.glow,14)
  m.lamp(x+2.294,A+2.091,z-.547)
  // Continue the masonry to the tree enclosure. The dark metal housings
  // keep the wiring on this side off the passage.
  k.box(2.731,-.232,-.202,2.371,h+.235,.487,slate,K.rubble,{s:5.39})
  solid(2.731,-.202,2.371,.487)
  k.box(2.939,1.184,.109,.378,1.011,.167,0xc7c3b7,K.goods)
  k.box(2.939,1.522,.214,.201,.292,.064,iron,K.iron)
  for(const j of [-1,1])
    k.rod([2.939+j*.064,2.191,.128],[2.939+j*.064,3.484,.128],.016,iron,K.iron)
  k.frame()
}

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
  for(const [a,b] of [[-5.85,82.19],[-5.53,86.42],[2.88,81.882],[2.68,86.23],[-2.42,81.2]]){
    k.box(a,-.42,b,.27,h+.13,.27,wood,K.wood)
    k.box(a,-.2,b,.39,.58,.39,stone,K.rubble)
    m.solids.box(a,b,.15,.15,0,A-.45,tree.y-.28)
  }
  talqaCafe(m,uv)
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
      paperCup(k,uv,u+.12*d,.74,v)
    }
  }
  if(m.group){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(frames,3))
    const glass=new T.Mesh(g,new T.MeshBasicMaterial({color:0x8ebcb9,transparent:true,opacity:.26,depthWrite:false,side:T.DoubleSide}))
    m.group.add(glass)
  }
}

