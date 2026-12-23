import { C, PI, cos, sin, TAU } from '../core.mjs'
import { gatePoint, gateYaw, A } from './bazaarPlan.mjs'
import { K } from './kit.mjs'

// Street facades on either side of the long stone-clad entrance piers.
export function entryWalls(m,k,r) {
  const mocha=0x523125, charcoal=0x272429, ivory=0xe2d0ad, sienna=0x874f43
  const wall=0xc1a07b, slate=0x655e59
  function frame(x=0,z=0,a=0){
    const [X,Z]=gatePoint(x,z)
    k.frame(X,A,Z,gateYaw+a)
  }
  const solid=(x,z,w,d,y0,y1)=>m.solids.box(...gatePoint(x,z),w/2,d/2,gateYaw,A+y0,A+y1)
  const opening=(x,y,z,w,h)=>{
    k.box(x,y-.075,z,w+.17,h+.18,.08,0x765f4c,K.plaster)
    k.box(x,y,z+.044,w,h,.057,0x20252e,K.iron)
    for(const s of [-1,1])k.box(x+s*w*.238,y+.07,z+.076,w*.438,h-.13,.025,0x485460,K.iron)
    for(let i=-3;i<=3;i++)k.box(x+w*i/7.1,y,z+.141,.017,h,.021,charcoal,K.iron)
    for(let i=0;i<3;i++)k.box(x,y+h*(.15+i*.338),z+.15,w,.022,.022,charcoal,K.iron)
    k.box(x,y-.109,z+.073,w+.25,.092,.258,0x947f69,K.plaster)
  }
  // Narrow pieces of masonry with their own coping, touching the shafts.
  for(const e of [-1,1]){
    k.box(e*2.347,-.45,-.727,.478,3.05,1.535,0x4e4949,K.rubble)
    k.box(e*2.37,2.59,-.72,.53,.12,1.61,0x958b7c,K.rubble)
    solid(e*2.347,-.727,.478,1.52,-.6,2.7)
  }
  // Weathered ochre residence over a rough stone foundation on the left.
  k.box(-5.272,-.82,-1.165,5.18,3.599,.304,0x706b67,K.rubble)
  k.box(-5.17,2.766,-3.025,5.077,4.951,4.118,wall,K.plaster)
  k.box(-5.15,2.703,-3.033,5.196,.141,4.241,0x877763,K.rubble)
  for(const y of [4.38,7.29])k.box(-5.15,y,-3,5.19,.135,4.24,0x9e8264,K.plaster)
  for(const x of [-6.4,-3.57])for(const y of [3.28,5.09])opening(x,y,-.92,1.04,y>4?1.49:.77)
  for(const x of [-7.37,-4.99]){
    for(const y of [3.656,5.81])for(const [sz,col,d] of [[.35,0x844f45,-.928],[.161,wall,-.919]]){
      k.quad([x-sz,y,d],[x,y-sz*1.25,d],[x+sz,y,d],[x,y+sz*1.25,d],col,K.plaster)
    }
  }
  for(const x of [-6.84,-5.66,-4.29]){
    k.box(x,.16,-.948,.92,1.9,.068,0x9b8976,K.plaster)
    k.box(x,.23,-.888,.825,1.69,.08,0xb7a58a,K.plaster)
    k.box(x,1.97,-.902,1.03,.115,.22,0x564332,K.wood)
  }
  k.box(-5.16,7.66,-3,5.33,.24,4.27,0x83725a,K.plaster)
  k.box(-5.16,7.9,-1.12,5.26,.68,.16,wall,K.plaster)
  for(const v of [-1.012,-.82]){
    k.box(-4.57,.012,v,4.28,.295,.36,slate,K.rubble)
    k.box(-4.57,.306,v,4.31,.043,.39,0x837b72,K.plaster)
  }
  solid(-4.57,-.87,4.31,.55,-.23,.33)
  frame(-2.615,-3.06,PI/2)
  opening(-.62,4.96,.01,1.01,1.37)
  k.box(0,4.41,.07,4.1,.12,.23,0xa28768,K.plaster)

  // Near side: raised double door with recessed stained-wood panels.
  frame()
  k.box(4.919,-1.01,.224,4.74,7.081,2.646,0x8c8071,K.rubble,{s:1.33})
  solid(4.919,.224,4.74,2.646,-1,6.15)
  k.box(5,6.06,.26,4.97,.196,2.76,0x786956,K.rubble)
  k.box(4.93,6.25,.1,4.74,1.796,2.97,0xb89b75,K.plaster)
  k.box(4.92,8.04,.12,4.95,.135,3.11,0x775f4b,K.plaster)
  k.box(5,8.165,.13,4.76,.582,2.976,0x9e845f,K.plaster)
  for(const a of [3.87,5.94]){
    opening(a,3.1,1.56,.922,1.32)
    opening(a,6.59,1.618,.95,1.08)
    k.box(a,-.4,1.564,1.47,2.78,.116,0x443328,K.wood)
    for(let i=-4;i<=4;i++)k.box(a+i*.154,-.16,1.631,.141,2.48,.058,0x6a402a,K.wood,{s:r()})
    for(const z of [.23,1.83,2.26])k.box(a,z,1.674,1.37,.065,.032,charcoal,K.iron)
    k.box(a,2.39,1.65,1.75,.116,.28,mocha,K.wood)
  }
  frame(2.553,.284,-PI/2)
  const merlot=0x57281b
  k.box(0,.274,0,2.387,2.69,.112,0x321f1d,K.wood)
  for(const e of [-1,1]){
    k.box(.569*e,.312,.065,1.119,2.602,.057,merlot,K.wood)
    for(let i=0;i<2;i++)for(let j=0;j<3;j++){
      const x=e*(.294+i*.501),y=.437+j*.819
      k.box(x,y,.104,.466,.726,.043,0x361916,K.wood)
      k.box(x,y+.039,.127,.402,.654,.036,0x673323,K.wood,{s:i*.6+j*.3})
      k.box(x,y+.075,.154,.323,.58,.028,0x51261c,K.wood)
      k.box(x,y+.092,.173,.278,.54,.017,0x643225,K.wood)
    }
    k.box(.106*e,1.311,.206,.039,.312,.046,0xd1a153,K.iron)
    for(const y of [1.32,1.6])k.rod([e*.106,y,.096],[e*.106,y,.231],.03,0xb88943,K.iron)
  }
  for(const y of [2.95,3.044])k.box(0,y,.066,2.54,.08,.228,mocha,K.wood)
  k.box(0,-.58,.197,2.42,.905,.41,0x817e77,K.rubble)
  k.box(.386,-.595,.436,1.648,.805,.14,0x787369,K.rubble)
  solid(2.357,.284,.422,2.42,-.58,.325)
  solid(2.117,.67,.13,1.648,-.58,.208)
  k.box(0,3.658,.044,2.61,.164,.13,0x382f2c,K.iron)
  for(let i=0;i<3;i++){
    const a=3.72+i*.074
    k.rod([-1.276,a,.165],[1.345,a+.05,.156],.018,charcoal,K.iron)
  }
  // Timber lintels, woven lamps and upper windows lining the two approaches.
  frame()
  for(const e of [-1,1]){
    const X=e<0?-2.52:2.52
    k.rod([e*2.8,3.05,-1.17],[e*1.404,3.025,-1.17],.099,mocha,K.bark,10)
    k.rod([e*1.54,3.066,-1.17],[e*1.54,2.69,-1.17],.012,0x37291e,K.iron)
    k.lathe(e*1.54,2.603,-1.17,[[.01,.028],[.081,.064],[.098,.18],[.01,.223]],0xe6bd74,K.glow,12)
    k.lathe(e*1.54,2.525,-1.17,[[.154,.01],[.18,.048],[.154,.194],[.084,.305],[.051,.347],[.01,.387]],0xaa7443,K.weave,18)
    for(let j=0;j<4;j++)k.lathe(e*1.54,2.548+j*.044,-1.17,[[.172-j*.005,0],[.172-j*.005,.011]],0x805232,K.wood,18)
    m.lamp(...lightLocation(e*1.54,2.55,-1.17))
    k.box(X,.155,-1.467,.163,.116,.226,0x36322e,K.iron)
    k.box(X*.958,.167,-1.467,.032,.081,.202,0xedc47b,K.glow)
  }
  // Low slatted seat on the left. Keep the doorway and the dark
  // passage behind it clear. The row opposite is in entryRow.mjs.
  frame(-2.212,-1.77,PI/2)
  for(let i=-2;i<=2;i++) k.box(0,.425,i*.085,1.28,.053,.076,0x905a32,K.wood)
  for(const x of [-.503,.503]){
    k.box(x,.024,0,.074,.402,.386,mocha,K.wood)
    k.box(x,0,-.197,.072,.885,.067,mocha,K.wood)
  }
  for(let i=0;i<3;i++) k.box(0,.55+.126*i,-.192,1.28,.102,.04,0x885630,K.wood)
  solid(-2.212,-1.77,.474,1.28,.02,.874)
  frame()
  // Keep the secondary route as a shaded side door, well behind the
  // first closed shop. The main line is visible past this opening.
  k.box(5.65,2.39,-14.915,2.10,1.21,2.48,0x837670,K.rubble)
  k.box(4.661,2.29,-14.92,.31,.183,2.68,mocha,K.bark)
  for(const v of [-13.76,-16.008]){
    k.box(4.772,-.14,v,.23,2.55,.212,0x6a4934,K.bark)
    solid(4.772,v,.23,.212,-.14,2.41)
  }
  // Folding metal leaves in the return stay inside the recess.
  for(const side of [-1,1]){
    const z=-14.89+side*.955
    k.box(5.123,.005,z,.784,2.23,.057,0x81492d,K.goods)
    for(const h of [.137,.947,2.1])k.box(5.123,h,z-side*.03,.776,.046,.035,0x623b29,K.iron)
    for(const x of [4.774,5.472])k.box(x,.034,z-side*.041,.042,2.169,.032,0x583629,K.iron)
    solid(5.123,z,.79,.096,.005,2.23)
  }
  k.box(4.741,3.56,-14.92,.33,.094,2.58,0x877b6d,K.rubble)
  k.box(5.94,-.4,-10.906,1.88,3.89,5.6,0x76685c,K.rubble)
  k.box(5.61,-.58,-14.84,3.16,.578,2.8,0x908986,K.flags)
  solid(5.61,-14.84,3.16,2.8,-.58,-.002)
  // A continuous foundation prevents small ground gaps where the two
  // rows of shops step away from the central building.
  for(const [u,v,w,d] of [[1.14,-5.08,7.5,8.03],[.155,-7.36,9.55,4.39],[-.661,-10.513,11.17,2.38],[2.75,-12.24,4.5,4.15],[.242,-11.62,3.63,2.12]]){
    k.box(u,-1.46,v,w,1.46,d,0x79736e,K.rubble,{skip:'t'})
    k.box(u,-.147,v,w,.151,d,0x999896,K.flags)
    solid(u,v,w,d,-.62,.004)
  }
  // The salmon upper floors mark the square from the approach. The
  // footprint below is the existing pair of shops at the end of the row.
  frame(4.54,-35.35,.105)
  const salmon=0xc57c5d, chalk=0xf1e1ce
  k.box(0,3.38,0,6.32,.55,7.15,0x776954,K.rubble,{skip:'u'})
  k.box(0,3.87,0,6.32,9.92,7.15,salmon,K.plaster)
  for(let i=0;i<4;i++){
    const h=3.84+i*3.12
    k.box(0,h,0,6.47,.132,7.29,chalk,K.plaster)
    if(i===3) break
    for(const x of (i===1?[-2.22,1.05]:[-2.22,.08,2.15]))opening(x,h+.78,3.61,.746,1.13)
  }
  k.box(0,13.78,0,6.47,.12,7.31,0xc6ad94,K.plaster)
  k.box(-3.156,3.91,3.575,.169,9.97,.142,chalk,K.plaster)
  k.rod([2.79,3.42,3.66],[2.79,13.88,3.66],.044,0x94826a,K.iron,8)
  frame(4.54,-35.35,.105-PI/2)
  for(let i=0;i<3;i++) {
    const h=3.84+i*3.12
    for(const x of [-2.08,1.39])opening(x,h+.78,3.18,.886,1.295)
    if(i===2)continue
    const u=i?-.92:2.54
    k.box(u,h+.98,3.33,.8,.536,.38,0xddcdb2,K.plaster)
    for(let j=0;j<8;j++) k.box(u,h+1.07+j*.043,3.528,.62,.022,.027,0x45443d,K.iron)
    k.tube([[u-.37,h+1.12,3.34,.021],[u-.57,h+.91,3.31,.022],
      [u-.61,h+.58,3.25,.022],[u-.35,h+.34,3.22,.021],[u+.31,h+.22,3.2,.021]],charcoal,K.iron)
  }
  k.frame()
  function lightLocation(u,y,v){const [x,z]=gatePoint(u,v);return [x,A+y,z]}
}

