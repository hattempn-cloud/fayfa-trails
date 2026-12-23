import { cos, sin, PI, rng } from '../core.mjs'
import { gatePoint, gateYaw as yaw, plan } from './bazaarPlan.mjs'
import { K } from './kit.mjs'

// Coordinates are local to the central 1024 × 512 rectangle of the market atlas.
export function paintCentralShop(g) {
  g.save()
  g.beginPath()
  g.rect(0,0,1024,512)
  g.clip()
  const r = rng(81165)
  const palette = ['#665650','#7d6351','#47505b','#625956','#56545a','#465d65',
    '#4c7481','#79949a','#778584','#c1ab89','#8e887c','#494943']
  g.fillStyle='#342f2c'
  g.fillRect(0,0,1024,512)
  // Slanted beds of slate, with fine mineral veins and flecks of rust.
  for(let row=-1;row<7;row++){
    let x=-128-r()*280
    while (x<1024) {
      const w=195+r()*380, y=row*88, inset=15+r()*64
      g.beginPath()
      g.moveTo(x,y+19)
      g.lineTo(x+w-inset,y+4)
      g.lineTo(x+w,y+85)
      g.lineTo(x+inset,y+98)
      g.closePath()
      g.fillStyle=palette[Math.max(0,Math.min(palette.length-1,row*2+Math.floor(r()*3)))]
      g.fill()
      g.lineWidth=2
      g.strokeStyle='#51433b'
      g.stroke()
      x+=w-inset+1
    }
  }
  for(let i=0;i<3450;i++) {
    const x=r()*1080-54, y=r()*534-12
    g.strokeStyle=i%3?'rgba(244,220,181,.17)':'rgba(27,23,27,.25)'
    g.lineWidth=.8+r()*2.5
    g.beginPath()
    g.moveTo(x,y)
    g.lineTo(x+8+r()*84,y-5+r()*10)
    g.stroke()
  }
  // A fruiting coffee branch on the right side of the plate.
  g.strokeStyle='#392620'
  g.lineWidth=12
  g.beginPath()
  g.moveTo(1008,493)
  g.quadraticCurveTo(786,285,858,51)
  g.stroke()
  for(const [x,y,rotation] of [[843,99,-.64],[840,158,3.9],[845,185,-.25],
    [869,273,-.48],[881,303,2.26],[919,375,2.77]]){
    g.save()
    g.translate(x,y)
    g.rotate(rotation)
    g.fillStyle='#143f36'
    g.beginPath()
    g.moveTo(0,0)
    g.bezierCurveTo(44,-62,91,-17,153,1)
    g.bezierCurveTo(91,22,61,63,0,0)
    g.fill()
    g.fillStyle='#467566'
    g.beginPath()
    g.moveTo(0,0)
    g.bezierCurveTo(44,-62,91,-17,153,1)
    g.lineTo(0,0)
    g.fill()
    g.strokeStyle='#b3bc86'
    g.lineWidth=2.8
    g.beginPath()
    g.moveTo(2,0)
    g.lineTo(149,1)
    g.stroke()
    g.restore()
  }
  for(let i=0;i<12;i++){
    const x=833+r()*68,y=205+r()*81
    for(const [color,u,v,rad] of [['#5a2320',0,0,18],['#c45036',-2,-3,14],['#ffe2b5',-5,-9,3]]){
      g.fillStyle=color
      g.beginPath()
      g.arc(x+u,y+v,rad,0,2*PI)
      g.fill()
    }
  }
  g.direction='rtl'
  g.textBaseline='middle'
  g.textAlign='center'
  g.lineJoin='round'
  g.font='bold 174px "Traditional Arabic","Arabic Typesetting","Cairo",serif'
  const name='دكان يحيى حسين'
  g.shadowColor='#221712'
  g.shadowBlur=14
  g.shadowOffsetY=8
  g.strokeStyle='#281e1f'
  g.lineWidth=29
  g.strokeText(name,417,264,741)
  g.shadowBlur=g.shadowOffsetY=0
  g.strokeStyle='#fff3df'
  g.lineWidth=17
  g.strokeText(name,417,264,741)
  g.fillStyle='#592f27'
  g.fillText(name,417,264,741)
  g.restore()
}

// The shop facing the gate divides the forecourt into two passages.
// Its shallow entrance is open, but the counter and back wall close the view.
export function entryPassage(m, signUv) {
  const lane = plan.lanes[0], c = cos(yaw), s = sin(yaw)
  // The ornament grid has four units to three metres across the frontage.
  const scale = .75
  const world = (u, v) => gatePoint(u*scale, v)
  const frame = (u = 0, v = 0, turn = 0) => {
    const [x, z] = world(u, v)
    const kit = m.k.frame(x, lane.y, z, yaw + turn)
    kit.at.scale({x:scale,y:1,z:1})
    return kit
  }
  const k = frame()
  const obstacle = (x, z, w, d, bottom, top) =>
    m.solids.box(...world(x, z), w * scale / 2, d / 2, yaw, lane.y + bottom, lane.y + top)
  const basalt = 0x928475, slate = 0x665d53, mortar = 0x817a70
  const walnut = 0x593222, cedar = 0x834a30, ebony = 0x38231d
  const bronze = 0x4c3928, brass = 0xc08c4d, ivory = 0xeadab2
  const dye = [0x92402c, 0xc6a35c, 0x274c50, 0x542932, 0x43606a]
  const panel = (x, y, z, w, h, tint, finish = K.cloth) =>
    k.quad([x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z],tint,finish)
  const diamond = (x, y, z, w, h, tint, finish = K.cloth) =>
    k.quad([x-w,y,z],[x,y-h,z],[x+w,y,z],[x,y+h,z],tint,finish)

  // Both stone piers frame the shop. The stair rises outside the left pier.
  for (const side of [-1, 1]) {
    const w = 2.32 - 1.23, x = side * (1.23 + w / 2)
    k.box(x, -.35, -8.815, w, 3.59, 1.05, basalt, K.rubble, {s:side*1.23})
    k.box(x, -.1, -8.79, w+.055, .33, 1.08, slate, K.rubble)
    k.box(x, .23, -8.79, w+.066, .052, 1.095, mortar, K.plaster)
    k.box(side*1.198, 0, -8.74, .13, 2.68, 1.17, walnut, K.wood)
    k.box(side*1.206, .03, -8.155, .17, 2.66, .115, cedar, K.wood)
    k.box(side*1.206, 2.53, -8.152, .215, .135, .165, ebony, K.wood, {skip:'u'})
    k.box(side*1.207, .035, -9.281, .178, 2.62, .11, walnut, K.wood)
    k.box(side*1.779,-.44,-9.77,1.094,3.69,.868,basalt,K.rubble,{s:side*4.31})
    obstacle(side*1.73, -9.24, 1.19, 1.92, -.25, 4.24)
    obstacle(side*1.456, -8.133, .64, .294, -.14, 2.67)
  }

  // A shadowed timber soffit under a projecting course of irregular stone.
  k.box(0, 2.732, -9.204, 2.51, .548, 1.994, slate, K.rubble, {skip:'u'})
  k.box(0, 2.636, -8.201, 2.765, .205, .235, walnut, K.wood, {skip:'u'})
  k.box(0, 2.658, -9.263, 2.649, .205, .16, walnut, K.wood, {skip:'u'})
  for (const z of [-8.52,-8.91])
    k.box(0, 2.666, z, 2.296, .091, .148, ebony, K.wood, {skip:'u'})
  obstacle(0, -9.005, 2.28, 2.39, 2.636, 4.274)
  k.box(0, 2.829, -8.186, 2.63, .389, .12, basalt, K.rubble, {s:3.8})
  k.box(0, 2.831, -8.074, 2.168, .266, .111, ebony, K.wood, {skip:'u'})
  k.tube([[-1.31,2.748,-8.067,.066],[-.81,2.737,-8.071,.085],
    [.28,2.727,-8.063,.074],[1.04,2.742,-8.056,.069],[1.313,2.756,-8.062,.059]],
    0x956443,K.bark,10)
  k.box(0, 3.089, -8.042, 2.262, .056, .194, walnut, K.wood, {skip:'u'})
  // Reversed light triangles above the doors, like the inset lintel trim.
  for (let i = -4; i <= 4; i++) {
    const x = i*.229
    k.quad([x-.094,3.058,-8.011],[x-.012,2.88,-8.01],
      [x+.012,2.88,-8.01],[x+.094,3.058,-8.011],ivory,K.plaster)
    diamond(x,3.01,-8.005,.024,.032,mortar,K.rubble)
    diamond(x-.036,3.039,-8.004,.016,.016,0xb0a18b,K.plaster)
    diamond(x+.036,3.039,-8.004,.016,.016,0xc2ad8b,K.plaster)
  }
  k.box(0, 3.226, -9.095, 4.672, .129, 2.694, ebony, K.wood, {skip:'u'})
  k.box(0, 3.355, -9.132, 4.632, .865, 2.576, 0xbca588, K.rubble, {s:4.7})
  k.box(0, 4.22, -9.107, 4.683, .071, 2.672, mortar, K.plaster)
  k.box(0, 3.353, -7.804, 4.679, .044, .135, 0x4a4037, K.wood)
  // A single weathered sign on the projecting course of lighter stone.
  k.box(0,3.401,-7.816,2.064,.789,.073,bronze,K.iron,{skip:'u'})
  k.quad([-1.017,3.414,-7.771],[1.017,3.414,-7.771],
    [1.017,4.178,-7.771],[-1.017,4.178,-7.771],0xffffff,K.litSign,signUv(1664,512))
  for(const x of [-.66,.66]){
    k.box(x,4.217,-7.658,.045,.047,.255,bronze,K.iron)
    k.box(x,4.196,-7.537,.154,.054,.172,0x332b25,K.iron,{skip:'u'})
    k.box(x,4.184,-7.537,.124,.015,.136,0xffdda3,K.led,{skip:'u'})
  }

  const iron=0x282423, glass=0xf3d6a8, ochre=0x884f32, rust=0x603322
  for (const side of [-1,1]) {
    // Dark hurricane lamps, each on a stepped mounting plate with a
    // curved bail, flared chimney and a wire guard around the glass.
    const x=side*1.879, z=-7.944
    k.box(x,2.517,-8.238,.33,.673,.13,iron,K.iron)
    k.box(x,2.668,-8.223,.526,.378,.147,0x433732,K.iron)
    k.box(x,2.787,-8.198,.647,.125,.142,iron,K.iron)
    for(const h of [2.56,3.138])
      k.rod([x,h,-8.19],[x,h,-8.148],.029,brass,K.iron,6)
    k.tube([[x,2.79,-8.16,.032],[x,3.096,-8.151,.032],[x,3.164,-8.026,.031],
      [x,3.112,z,.026],[x,3.058,z,.019]],iron,K.iron,8)
    k.lathe(x,2.522,z,[[.005,0],[.166,.021],[.176,.089],[.106,.152],[.14,.171]],bronze,K.iron,10)
    k.lathe(x,2.522,z,[[.114,.162],[.128,.207],[.091,.359],[.097,.38]],glass,K.glow,10)
    k.lathe(x,2.522,z,[[.146,.372],[.135,.41],[.076,.449],[.079,.503],[.104,.521],[.021,.548]],iron,K.iron,10)
    for(const e of [-1,1]){
      k.tube([[x+e*.103,2.59,z,.019],[x+e*.179,2.689,z,.018],[x+e*.159,2.97,z,.019],
        [x+e*.06,3.014,z,.02]],iron,K.iron,6)
      k.rod([x+e*.097,2.696,z+.087],[x-e*.095,2.898,z+.094],.008,bronze,K.iron,4)
    }
    const [lx,lz]=world(x,z)
    m.lamp(lx,lane.y+2.81,lz)
    const u=side*.976
    k.lathe(u,3.025,-7.89,[[.083,0],[.097,.021],[.088,.16],[.046,.193],[.032,.211]],0xffb452,K.weave,9)
    k.lathe(u,3.025,-7.89,[[.003,0],[.076,.004],[.073,.021]],0xffc889,K.glow,9)
    for(let i=0;i<8;i++)for(const d of [-1,1]){
      const p=i*PI/4,q=p+d*PI/4
      k.rod([u+.096*cos(p),3.047,-7.89+.096*sin(p)],
        [u+.09*cos(q),3.171,-7.89+.09*sin(q)],.006,brass,K.iron,4)
    }

    // Retain the open passage. The boards, studs, and fielded lower panels
    // follow the hinges so neither jamb projects into the walkable opening.
    for(let leaf=0;leaf<(side<0?2:1);leaf++){
      const w=side<0?.555:.627
      frame(side*(1.132+leaf*.555),-8.074+leaf*.087,-side*(leaf?-.16:.21))
      const u=side*w/2
      k.box(u,.04,0,w,2.552,.046,leaf?0x804229:ochre,K.wood)
      for(let column=0;column<3;column++){
        const pitch=(w-.064)/3, x=u+(column-1)*pitch
        k.box(x,.766,.029,pitch-.009,1.765,.021,column===1?0x8a4b2d:0x81462e,K.wood,{s:column*.17})
        for(const h of [1.12,1.827,2.288]){
          k.rod([x,h,.038],[x,h,.052],.023,0x5b3621,K.iron,7)
          k.rod([x,h,.052],[x,h,.064],.021,0xaf7750,K.iron,7,.007)
        }
      }
      k.box(u,.207,.034,w-.104,.469,.035,0x5a2c18,K.wood)
      k.box(u,.229,.051,w-.153,.425,.024,0x9c5b36,K.wood)
      k.box(u,.259,.064,w-.202,.365,.015,0x76402a,K.wood)
      k.box(u,.707,.036,w-.041,.047,.037,0x64361e,K.plank)
      for(const e of [-1,1]){
        k.box(u+e*(w/2-.013),.052,.025,.025,2.537,.031,rust,K.iron)
        k.box(u,e<0?.045:2.565,.025,w,.025,.031,rust,K.iron)
      }
      const edge=side*(leaf?.04:w-.042)
      for(const h of [.201,2.243]){
        k.rod([edge,h-.108,.033],[edge,h+.217,.033],.019,rust,K.iron,7)
        k.box(edge-side*.054,h,.042,.126,.033,.032,ochre,K.iron)
      }
      if(side>0){
        k.box(u+.065,1.56,.059,.188,.114,.032,bronze,K.iron)
        k.rod([u+.063,1.593,.069],[u+.063,1.593,.136],.027,brass,K.iron)
        const ring=[]
        for(let i=0;i<=14;i++){
          const a=i*PI/7
          ring.push([u+.063+.111*cos(a),1.51+.085*sin(a),.116,.012])
        }
        k.tube(ring,0xb18458,K.iron,6)
        k.box(u+.022,1.307,.067,.078,.082,.037,0xb29c73,K.iron)
        k.box(u+.022,1.331,.088,.01,.023,.009,ebony,K.iron)
      }
    }
    frame()
  }
  // A white cabinet just inside the left jamb, topped with small tins.
  for(let j=0;j<5;j++)
    k.box(-.989,.022+j*.222,-8.465,.392,.218,.443,0xe6e3db,K.goods)
  for(let i=0;i<3;i++){
    const u=-1.11+i*.121
    k.lathe(u,1.131,-8.381,[[.05,0],[.054,.112],[.046,.13],[.003,.13]],0xf2efdf,K.goods,9)
    k.lathe(u,1.131,-8.381,[[.055,.043],[.055,.086]],dye[i],K.cloth,9)
  }

  // White cards with rows of tiny lapel pins stand in a black display rack.
  function card(x,y,z,w,h) {
    k.box(x,y,z,w,h,.022,0xf4efdb,K.plaster)
    for(let i=0;i<7;i++)for(let j=0;j<8;j++){
      const u=x+w*((i+.5)/7-.5)
      panel(u,y+h*(j+.655)/9,z+.015,w*.093,h*.055,dye[(i*3+j+j*i)%5],K.goods)
    }
  }
  for(const x of [.747,1.112]){
    k.box(x,.02,-8.497,.032,1.261,.031,iron,K.iron)
    k.box(x,.021,-8.514,.04,.052,.464,iron,K.iron)
  }
  // Small stacked labels on the folding leaf, visible from the gate.
  for(const [i,ink] of [0xe7e4cc,0x83796a,0xeadfbd,0x3f4d58,0xcdac56].entries()){
    const h=1.7-i*.113
    k.box(-1.67,h,-7.941,.478,.093,.035,ink,K.goods)
    for(let j=0;j<3;j++)k.box(-1.82+j*.127,h+.043,-7.918,.089,.018,.013,i%2?ivory:bronze,K.goods)
  }
  k.box(.926,.384,-8.614,.419,.445,.277,0xd8d4cb,K.cloth)
  card(.961,.752,-8.425,.381,.531)
  card(.801,.347,-8.391,.349,.386)
  obstacle(2.055,-8.139,.495,.252,-.05,1.24)
  // Small stacking crates behind the folded right shutter.
  for(let i=0;i<3;i++)
    k.box(2.055,.004+i*.27,-8.148,.467,.264,.22,0x745039,K.wood,{s:i*.17})

  // Rear masonry closes the centre of the fork at all standing heights.
  k.box(0,-.54,-10.322,4.646,3.776,.25,basalt,K.rubble,{s:7.31})
  obstacle(0,-10.322,4.646,.25,-.54,4.25)
  k.box(0,-.52,-9.346,4.607,.514,2.18,slate,K.rubble)
  k.box(0,-.114,-8.703,2.362,.134,1.99,0x8c8276,K.flags)
  obstacle(0,-8.703,2.262,1.99,-.52,.02)
  const [tx,tz]=world(0,-8.703)
  const threshold={x:tx,z:tz,c,s,hw:1.131*scale,hd:.995,y:lane.y+.02}
  m.thresholds ??= []
  m.thresholds.push(threshold)

  // Dark metal shelving, with two open bays of stock.
  k.box(0,.04,-10.155,2.455,2.587,.097,0x493126,K.wood)
  for(const x of [-1.14,0,1.14])
    k.box(x,.02,-9.97,.049,2.41,.326,iron,K.iron)
  for(let j=0;j<5;j++) {
    const h=.877+.332*j
    k.box(0,h,-9.966,2.294,.03,.303,0x825335,K.wood)
    k.box(0,h-.019,-9.832,2.328,.031,.036,iron,K.iron)
  }
  k.box(0,.016,-9.946,2.373,.833,.462,0x372d24,K.wood)
  for(const side of [-1,1]){
    const x=side*.561
    k.box(x,.089,-9.707,1.036,.685,.036,0x61442c,K.wood)
    k.box(x,.675,-9.677,.221,.027,.037,brass,K.iron)
  }
  obstacle(0,-9.937,2.409,.515,-.36,.904)
  // Polished brass cups, with stems, handles and dark turned bases.
  for(const [x,j] of [[-.967,2],[-.438,2],[.276,3],[.742,3],[-.721,1]]){
    const y=.907+.332*j,z=-9.942
    k.box(x-.003,y,z,.137,.046,.108,iron,K.iron)
    k.lathe(x,y+.045,z,[[.077,0],[.061,.019],[.019,.045],[.014,.108],[.054,.121],
      [.091,.194],[.101,.215],[.089,.219],[.065,.16]],0xffce70,K.iron,10)
    for(const e of [-1,1])
      k.tube([[x+e*.081,y+.238,z,.009],[x+e*.148,y+.249,z,.009],
        [x+e*.129,y+.184,z,.009],[x+e*.057,y+.166,z,.009]],0xe4b152,K.iron,5)
  }
  for(let i=0;i<4;i++){
    const x=-.978+.251*i
    k.lathe(x,.907,-9.931,[[.072,0],[.08,.019],[.087,.143],[.109,.208],[.029,.214]],
      0xc6a572,K.goods,9)
    panel(x,.963,-9.843,.118,.084,0x563524,K.goods)
    k.box(x,1.903,-9.944,.224,.17,.143,0xa59476,K.goods)
    panel(x,1.919,-9.867,.174,.131,dye[i],K.goods)
  }
  for(let j=0;j<6;j++)
    k.box(.742,1.571+j*.043,-9.956,.597,.041,.231,dye[j%5],K.cloth,{s:j*.12})
  for(let j=0;j<3;j++)for(let i=0;i<4-j;i++){
    const x=.196+(i+j*.5)*.148
    k.lathe(x,.907+j*.094,-9.932,[[.061,0],[.06,.092],[.004,.093]],0x889282,K.iron,8)
  }
  for(let i=0;i<6;i++){
    const a=i*PI/3,x=.229*cos(a),z=-8.974+.198*sin(a)
    k.rod([0,2.605,-8.974],[x,2.477,z],.011,brass,K.iron,5)
    k.lathe(x,2.448,z,[[.013,0],[.072,.023],[.039,.062]],brass,K.iron,7)
    k.lathe(x,2.503,z,[[.026,0],[.029,.028],[.003,.073]],0xffbe6f,K.glow,7)
  }
  k.rod([0,2.561,-8.974],[0,2.721,-8.974],.036,bronze,K.iron,9)
  const [lx,lz]=world(0,-9.041)
  m.lamp(lx,lane.y+2.471,lz)
  k.frame()
  return threshold
}
