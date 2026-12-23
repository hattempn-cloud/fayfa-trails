import { K } from './kit.mjs'
import { plan } from './bazaarPlan.mjs'
import { PI, sin, cos, rng } from '../core.mjs'

const plaster=0xa37c5c, lime=0xe8dcc5, iron=0x302824, brass=0xa97e46
const beam=0x674630, cedar=0x926642, earth=0x735540
const led=K.led ?? K.glow

// Work along the wall in the direction of the visitor's walk. Positive v
// points out over the lane. All supports are cantilevered from the shops.
export function coveredLane(m) {
  const row=plan.shops.filter(b=>b.covered).sort((a,b)=>b.x-a.x)
  row.forEach((b,index)=>coveredBay(m,b,index,index===row.length-1))
  m.k.frame()
}

function coveredBay(m,b,index,last) {
  const length=b.w, origin=b.x+length/2, y=b.y, z=b.z-b.d/2
  const k=m.k.frame(origin,y,z,PI), random=rng(631208+index)
  const light=(u,h,v)=>m.lamp(origin-u,y+h,z-v)
  const reach=1.25, height=3.254, rim=6.265
  const tint=[0xa8886b,0x957256,0x98775e,0xb19270]
  const white=0xe3d9c4
  // Individual rooms are centred on their own plots, including when a
  // facade steps back from its neighbours. Even the sills stay under 1.5 m.
  const depth=b.d-.117+reach, middle=reach-depth*.5
  k.box(length/2,height,middle,length-.004,rim-height,depth,plaster,K.plaster,{skip:'u'})
  k.box(length/2,rim,middle,length-.004,.139,depth+.13,white,K.plaster,{skip:'u'})
  k.box(length/2,rim+.139,1.124,length-.004,.47,.205,plaster,K.mud)
  k.box(length/2,rim+.609,1.124,length-.004,.063,.252,white,K.plaster)
  k.box(length/2,height-.066,.605,length-.004,.084,1.256,0xa28a70,K.plaster,{skip:'u'})
  k.box(length/2,height-.112,1.193,length-.004,.128,.144,white,K.plaster,{skip:'u'})
  k.box(length/2,height+.02,1.263,length-.044,.754,.062,0x785b48,K.plaster)
  for(const u of [.047,length-.047]) {
    k.box(u,3.158,.644,.092,.124,1.315,white,K.plaster,{skip:'u'})
    k.box(u,3.274,1.266,.091,2.975,.088,lime,K.plaster)
  }
  m.solids.box(b.x,z-middle,length*.5,depth*.5,PI,y+3.133,y+rim+.61)
  const ribs=Math.ceil(length/1.33)
  for(let i=0;i<=ribs;i++){
    const u=.112+(length-.224)*i/ribs
    k.box(u,2.934,.597,.162,.261,1.17,earth,K.plaster,{skip:'u'})
    k.box(u,2.916,.592,.169,.027,1.167,white,K.plaster,{skip:'u'})
    k.box(u,2.881,.123,.156,.065,.209,white,K.plaster)
  }
  const wire=[]
  for(let j=0;j<=8;j++){
    const f=j/8
    wire.push([length*f,2.84-(.069+.025*(index%2))*sin(PI*f),.105,.014])
  }
  k.tube(wire,0x251f1d,K.iron,5)
  k.box(.052,2.811,.093,.033,.063,.068,0x908979,K.iron)
  const u=length/2, l=u, body=tint[index%tint.length]
  // Dark timber-shuttered upper rooms. Each sill sits above the open
  // eaves. Light plaster reveals and vent slits break up the upper wall.
  const win=u+(index%2?.19:-.204)
  k.box(win,4.396,1.274,1.034,1.255,.084,0x1b1917,K.iron)
  for(const e of [-1,1]){
    k.box(win+e*.567,4.315,1.302,.117,1.457,.124,white,K.plaster)
    k.box(win+e*.246,4.43,1.35,.46,1.17,.064,0x57402f,K.wood)
    for(let j=0;j<9;j++)
      k.box(win+e*.246,4.517+j*.106,1.399,.422,.054,.042,beam,K.wood,{s:j*.72})
  }
  k.box(win,4.286,1.343,1.322,.097,.282,white,K.plaster,{skip:'u'})
  k.box(win,5.666,1.297,1.293,.138,.176,white,K.plaster,{skip:'u'})
  for(let j=-1;j<=1;j++)k.box(win+j*.222,5.945,1.255,.111,.124,.023,0x372b23,K.iron)
  // The original shop openings are 1.70 × 2.25 metres. These narrow
  // strips only coat the solid piers and leave the original floors intact.
  for(const e of [-1,1]) {
    const w=l-.871
    k.box(u+e*(.871+w*.5),-.251,.027,w,3.459,.091,body,K.plaster,{s:index*3.19})
    k.box(u+e*(l-.079),-.056,.079,.144,2.688,.065,white,K.plaster)
    k.box(u+e*.903,0,.14,.112,2.252,.136,white,K.plaster)
    shutter(k,u,e,index)
  }
  k.box(u,2.477,.032,b.w, .738,.094,body,K.plaster,{s:index*3.194})
  k.box(u,2.235,.127,3.412,.252,.134,0x643e26,K.goods)
  for(let j=-5;j<=5;j++){
    const p=u+j*.297
    for(const e of [-1,1]){
      k.rod([p-.146,2.362,.205],[p,2.361+e*.105,.205],.011,iron,K.iron,4)
      k.rod([p+.146,2.362,.205],[p,2.361+e*.105,.205],.011,iron,K.iron,4)
    }
  }
  // Uneven whitewash built up around the opening, with a thin strip of
  // dark wood beneath the individually modelled plaster crest.
  const crest=l-.059
  k.box(u,2.485,.134,crest*2,.047,.138,white,K.plaster)
  k.box(u,2.541,.131,(crest-.083)*2,.062,.076,beam,K.bark)
  let prev=2.694
  for(let j=0;j<20;j++){
    const a=u-crest+2*crest*j/20, b=a+2*crest/20
    const end=2.661+.031*sin(PI*(j+1)/20)+.036*random()
    k.quad([a,2.571,.18],[b,2.571,.18],[b,end,.18],[a,prev,.18],lime,K.plaster)
    k.quad([a,prev,.18],[b,end,.18],[b,end,.021],[a,prev,.021],white,K.plaster)
    prev=end
  }
  const post=u-l+.106
  sconce(k,post)
  light(post,2.235,.497)
  // Small flush floor lights pick out the paving at the side of each bay.
  k.rod([post,.164,.112],[post,.164,.167],.089,iron,K.iron,12)
  k.lathe(post,.029,.134,[[.049,0],[.058,.038],[.03,.067]],iron,K.iron,8)
  k.rod([post,.164,.164],[post,.164,.175],.052,0xffedca,led,12,.001)
  light(post,.188,.282)
  if(index===1||index===3)meter(k,post)

  if(last){
    // The display sits in front of one folded shutter, never the threshold.
    const end=length-.436
    shelf(k,end)
    m.solids.box(origin-end,z-.377,.363,.201,PI,y-.04,y+1.391)
    farLamp(k,length)
    light(length-.099,2.293,.772)
  }
}

// A pressed steel double-leaf shutter folded flat, with narrow diagonal
// ribs, raised diamond centre plates, and a small leaf in each bottom field.
function shutter(k,u,e,index){
  const x=u+e*1.313, face=.221
  const enamel=[0x8b573a,0x835033,0x784a32,0x926349][index%4]
  const trim=0x4b3022
  k.box(x,.041,.191,.806,2.17,.061,enamel,K.goods)
  for(const off of [-.391,0,.391])
    k.box(x+off,.045,face+.012,.024,2.164,.027,trim,K.iron)
  for(const y of [.049,.455,1.302,2.177])
    k.box(x,y,face+.011,.799,.033,.026,trim,K.iron)
  for(const side of [-1,1]){
    const a=x+side*.194
    for(const y of [.887,1.757]){
      for(const v of [-.025,.025])for(const d of [-1,1])
        k.rod([a-.137+v,y-d*.389,face+.019],[a+.137+v,y+d*.389,face+.019],
          .012,trim,K.iron,4)
      const f=face+.038
      k.quad([a-.086,y,f],[a,y-.126,f],[a+.086,y,f],[a,y+.126,f],0xab734d,K.iron)
    }
    k.rod([a,.431,face+.016],[a,.171,face+.016],.012,trim,K.iron,4)
    for(const d of [-1,1]){
      const p=a+d*.077
      k.quad([a,.298,face+.019],[p,.162,face+.019],[p,.213,face+.019],
        [a+d*.047,.303,face+.019],trim,K.iron)
    }
  }
  k.box(x+e*.204,1.051,.268,.231,.044,.042,iron,K.iron)
  for(const a of [-1,1])
    k.rod([x+e*.204+a*.073,1.074,.277],[x+e*.204+a*.073,1.074,.301],.014,brass,K.iron,6,.006)
}

function sconce(k,x){
  k.box(x,2.044,.235,.106,.491,.113,iron,K.iron)
  const pts=[]
  for(let i=0;i<=11;i++){
    const a=i*PI/11
    pts.push([x,2.154+.476*sin(a*.71),.263+.355*(1-cos(a*.64)),.021])
  }
  k.tube(pts,iron,K.iron,7)
  const [u,h,v]=pts.at(-1)
  k.rod([u,h-.118,v],[u,h+.008,v],.017,iron,K.iron)
  k.lathe(u,h-.406,v,[[.001,0],[.108,.018],[.111,.037],[.069,.059]],iron,K.iron,10)
  k.lathe(u,h-.406,v,[[.068,.048],[.088,.112],[.063,.248],[.056,.28]],0xffecd2,led,10)
  k.lathe(u,h-.406,v,[[.102,.25],[.115,.266],[.058,.338],[.019,.351]],iron,K.iron,10)
  for(let i=0;i<4;i++){
    const a=PI*.5*i
    k.rod([u+.089*cos(a),h-.36,v+.089*sin(a)],[u+.084*cos(a),h-.126,v+.084*sin(a)],.009,iron,K.iron,5)
  }
}

function meter(k,x){
  k.box(x,.84,.286,.213,.746,.146,0xaaa9a0,K.goods)
  k.box(x,.869,.359,.188,.686,.027,0xd6d0c3,K.goods)
  k.box(x,1.119,.375,.113,.175,.014,0x3d4241,K.iron)
  k.box(x,1.247,.382,.087,.032,.013,0xa4b697,K.goods)
  k.quad([x-.04,.955,.387],[x+.04,.955,.387],[x+.007,1.033,.387],
    [x-.007,1.033,.387],0xf7c644,K.goods)
  for(let j=0;j<4;j++)k.box(x,.892+j*.013,.379,.109,.005,.009,0x393834,K.goods)
  k.tube([[x,1.58,.289,.014],[x,1.77,.268,.014],[x,1.819,.144,.014],
    [x,2.85,.093,.014]],iron,K.iron,6)
}

function shelf(k,x){
  const blue=0x35727b, steel=0xaaa69b
  for(const e of [-1,1]){
    const p=x+e*.335
    k.rod([p,.097,.366],[p,1.401,.298],.024,blue,K.iron,6)
    k.box(p,.07,.411,.046,.054,.376,blue,K.iron)
    for(const v of [.274,.564])
      k.rod([p-.018,.049,v],[p+.018,.049,v],.047,iron,K.iron,9)
  }
  k.box(x,1.344,.297,.716,.108,.043,blue,K.iron)
  for(let j=0;j<4;j++){
    const h=.121+.313*j
    k.box(x,h,.432,.71,.019,.287,steel,K.iron)
    for(const e of [-1,1]){
      k.rod([x+e*.348,h,.284],[x+e*.348,h,.585],.015,blue,K.iron,5)
      k.rod([x+e*.348,h+.098,.284],[x+e*.348,h+.098,.585],.007,steel,K.iron,5)
    }
    for(const v of [.295,.578]){
      for(const lift of [.045,.1])k.rod([x-.345,h+lift,v],[x+.345,h+lift,v],.006,steel,K.iron,4)
      for(let i=-8;i<=8;i++)
        k.rod([x+.043*i,h,v],[x+.043*i,h+.098,v],.005,steel,K.iron,4)
    }
  }
}

function farLamp(k,end){
  const x=end-.052
  k.rod([x,-.041,.154],[x,3.179,.154],.084,beam,K.bark,9)
  k.rod([x,2.936,.023],[x,2.936,.956],.072,beam,K.bark,8)
  k.rod([x,2.297,.141],[x,2.905,.657],.058,cedar,K.bark,8)
  k.rod([x,2.414,.767],[x,2.932,.767],.011,iron,K.iron)
  k.lathe(x,2.183,.767,[[.191,0],[.208,.045],[.176,.124],
    [.071,.227],[.036,.302]],0xcb955e,K.weave,16)
  k.lathe(x,2.169,.767,[[.002,.002],[.152,.013],[.174,.041]],0xffdda4,led,13)
}

