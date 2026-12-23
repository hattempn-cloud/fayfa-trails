import { cos, sin, PI } from '../core.mjs'
import { gatePoint, gateYaw as yaw, plan } from './bazaarPlan.mjs'
import { K } from './kit.mjs'

// The fabric shop facing the gate divides the forecourt into two passages.
// Its shallow entrance is open, but the counter and back wall close the view.
export function entryPassage(m) {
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
  const basalt = 0x625f59, slate = 0x423e3b, mortar = 0x817a70
  const walnut = 0x593222, cedar = 0x834a30, ebony = 0x38231d
  const bronze = 0x4c3928, brass = 0xc08c4d, black = 0x231e1b, ivory = 0xeadab2
  const dye = [0x92402c, 0xc6a35c, 0x274c50, 0x542932, 0x43606a]
  const panel = (x, y, z, w, h, tint, finish = K.cloth) =>
    k.quad([x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z],tint,finish)
  const diamond = (x, y, z, w, h, tint, finish = K.cloth) =>
    k.quad([x-w,y,z],[x,y-h,z],[x+w,y,z],[x,y+h,z],tint,finish)

  // The left pier is narrower to leave a recess for the dark stair.
  for (const side of [-1, 1]) {
    const end = side < 0 ? 1.68 : 2.32, w = end - 1.23, x = side * (1.23 + w / 2)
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
  // Short return flight, partly hidden behind a cheek wall. The top
  // landing and grille close off this recess independently of the alley.
  k.box(-2.005, 1.02, -9.278, .635, 2.27, .116, black, K.plaster)
  for (let i = 0; i < 7; i++) {
    const y = (i+1)*.174, z = -8.335-i*.151
    k.box(-1.984, -.06, z, .611, y+.06, .154, slate, K.rubble, {s:i*1.47})
    k.box(-1.984, y-.027, z+.009, .614, .036, .174, 0x696564, K.plaster)
    k.box(-2.293, -.09, z, .093, y+.64, .153, basalt, K.rubble)
    k.box(-2.293, y+.55, z, .11, .043, .164, mortar, K.plaster)
    k.box(-2.228+i*.079, 1.235, -9.21, .031, 1.92, .03, 0x352e27, K.wood)
  }
  k.rod([-2.275,.95,-8.248],[-2.275,2.12,-9.257],.025,bronze,K.iron)
  for (const i of [0,3,6])
    k.rod([-2.275,.565+i*.174,-8.335-i*.151],[-2.275,1.054+i*.174,-8.335-i*.151],.016,bronze,K.iron)

  // A shadowed timber soffit under a projecting course of irregular stone.
  k.box(0, 2.732, -9.204, 2.51, .548, 1.994, slate, K.rubble, {skip:'u'})
  k.box(0, 2.636, -8.201, 2.765, .205, .235, walnut, K.wood, {skip:'u'})
  k.box(0, 2.658, -9.263, 2.649, .205, .16, walnut, K.wood, {skip:'u'})
  for (const z of [-8.52,-8.91])
    k.box(0, 2.666, z, 2.296, .091, .148, ebony, K.wood, {skip:'u'})
  obstacle(0, -9.005, 2.28, 2.39, 2.636, 4.274)
  k.box(0, 2.829, -8.186, 2.63, .389, .12, basalt, K.rubble, {s:3.8})
  k.box(0, 2.831, -8.074, 2.168, .266, .111, ebony, K.wood, {skip:'u'})
  k.box(0, 2.781, -8.048, 2.262, .056, .185, walnut, K.wood, {skip:'u'})
  k.box(0, 3.089, -8.042, 2.262, .056, .194, walnut, K.wood, {skip:'u'})
  // Reversed light triangles above the doors, like the inset lintel trim.
  for (let i = -4; i <= 4; i++) {
    const x = i*.229
    k.quad([x-.094,3.058,-8.011],[x-.012,2.88,-8.01],
      [x+.012,2.88,-8.01],[x+.094,3.058,-8.011],ivory,K.plaster)
    diamond(x,3.01,-8.005,.027,.032,walnut,K.wood)
  }
  k.box(0, 3.226, -9.095, 4.672, .129, 2.694, ebony, K.wood, {skip:'u'})
  k.box(0, 3.355, -9.132, 4.632, .865, 2.576, 0x81796f, K.rubble, {s:4.7})
  k.box(0, 4.22, -9.107, 4.683, .071, 2.672, mortar, K.plaster)
  k.box(0, 3.353, -7.804, 4.679, .044, .135, 0x4a4037, K.wood)
  for (let i=-4;i<=4;i++)
    k.box(i*.527,3.151,-8.002,.088,.087,.585,walnut,K.wood,{skip:'u',s:i*.61})

  // Bronze sconces with faceted amber glass, a pierced cap and a finial.
  for (const side of [-1,1]) {
    const x=side*1.465, z=-7.887
    k.box(x,2.648,-8.235,.22,.507,.122,bronze,K.iron)
    k.rod([x,2.776,-8.223],[x,3.126,z],.022,bronze,K.iron)
    k.rod([x,3.124,-8.223],[x,3.124,z],.027,brass,K.iron)
    k.lathe(x,2.66,z,[[.01,0],[.048,.04],[.034,.09],[.11,.121],[.11,.148]],bronze,K.iron,8)
    k.lathe(x,2.66,z,[[.083,.14],[.125,.322]],0xffc875,K.glow,8)
    k.lathe(x,2.66,z,[[.145,.318],[.147,.346],[.066,.412],[.028,.426],[.016,.47]],bronze,K.iron,8)
    for(let i=0;i<6;i++){
      const du=cos(i*PI/3), dv=sin(i*PI/3)
      k.rod([x+.09*du,2.8,z+.09*dv],[x+.132*du,2.99,z+.132*dv],.009,brass,K.iron,4)
    }
    const [lx,lz]=world(x,z)
    m.lamp(lx,lane.y+2.9,lz)
    const u=side*.792
    k.rod([u,3.204,-7.839],[u,3.235,-7.839],.069,brass,K.iron,10)
    k.lathe(u,3.183,-7.839,[[.001,0],[.052,.012],[.05,.027]],0xffc889,K.glow,10)
  }

  // The woven panel and small standing frames carry original geometric
  // designs. All their inlays share the street's existing draw call.
  function tapestry(x,y,w,h,index) {
    k.box(x,y-.029,-7.725,w+.071,h+.061,.078,ebony,K.wood,{skip:'u'})
    panel(x,y,-7.675,w,h,dye[index])
    for (const side of [-1,1]) {
      const edge=y+h/2+side*h*.388
      panel(x,edge-.013,-7.668,w,.026,ivory)
      panel(x,edge-side*.048,-7.664,w,.017,brass)
    }
    const n=w>1?3:1
    for (let j=0;j<n;j++) {
      const u=x+(j-(n-1)/2)*w/n
      diamond(u,y+h*.5,-7.657,.186,h*.258,ivory)
      diamond(u,y+h*.5,-7.65,.127,h*.181,dye[(index+2)%5])
      diamond(u,y+h*.5,-7.644,.064,h*.092,brass)
    }
  }
  frame(0,-.079)
  tapestry(0,3.484,1.916,.62,3)
  for(const i of [-1,0,1]) {
    const x=i*.923
    k.box(x,4.28,-7.844,.372,.059,.316,bronze,K.iron)
    k.box(x,4.321,-7.851,.048,.34,.046,bronze,K.iron)
    tapestry(x,4.353,.528,.644,i===0?0:i<0?2:4)
  }

  // Both leaves swing out against the jambs. The left leaf carries a
  // shallow rack of folded woven samples, with a larger stand opposite.
  function rack(x,y,z,w,n) {
    for(const side of [-1,1])
      k.box(x+side*w*.5,y,z,.026,n*.154+.075,.073,bronze,K.iron)
    for(let i=0;i<n;i++) {
      const h=y+i*.154
      k.box(x,h,z,w,.029,.135,walnut,K.wood,{skip:'u'})
      for(const side of [-1,1]) {
        const u=x+side*w*.226
        k.box(u,h+.029,z,w*.423,.108,.071,dye[(i*2+(side<0?1:2))%5],K.cloth)
        panel(u,h+.05,z+.041,w*.42,.028,ivory)
      }
      k.box(x,h+.036,z+.072,w,.017,.019,brass,K.iron)
    }
  }
  for(const side of [-1,1]) {
    const width=side<0?.511:.582
    frame(side*1.205,-8.049,-side*.144)
    const x=side*width/2
    k.box(x,.045,0,width,2.49,.085,cedar,K.wood,{s:side*.72})
    for(const edge of [-1,1])
      k.box(x+edge*(width/2-.031),.052,.055,.062,2.48,.041,walnut,K.wood)
    for(const y of [.096,.702,1.676,2.402]) {
      k.box(x,y,.061,width,.079,.04,walnut,K.wood)
      for(const edge of [-1,1])
        k.rod([x+edge*(width/2-.051),y+.042,.072],
          [x+edge*(width/2-.051),y+.042,.095],.017,brass,K.iron,7,.006)
    }
    for(const [y,h] of [[.427,.197],[1.207,.347],[2.067,.244]]) {
      diamond(x,y,.048,.155,h,walnut,K.wood)
      diamond(x,y,.054,.126,h*.84,0xb27549,K.wood)
      diamond(x,y,.061,.081,h*.55,ebony,K.wood)
      diamond(x,y,.068,.031,h*.21,brass,K.iron)
    }
    for(const y of [.28,1.91]) {
      k.box(side*.103,y,.088,.208,.041,.025,bronze,K.iron)
      k.rod([0,y-.047,.081],[0,y+.092,.081],.024,brass,K.iron,8)
    }
    if(side<0)rack(x,.817,.146,.38,5)
  }
  frame(2.057,-8.141,-.11)
  for(const side of [-1,1]) {
    const x=side*.206
    k.rod([x,.012,.095],[x,1.234,-.033],.021,ebony,K.wood)
    k.rod([x,.012,-.117],[x,1.234,-.033],.021,ebony,K.wood)
  }
  rack(0,.232,.012,.419,6)
  obstacle(2.055,-8.139,.495,.252,-.05,1.24)
  frame()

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

  // Walnut case, faded bolts of cloth and thread reels behind the counter.
  k.box(0,.056,-10.155,2.459,2.598,.097,ebony,K.wood)
  for(const side of [-1,1]){
    const x=side*1.154
    k.box(x,.843,-10.01,.076,1.73,.233,walnut,K.wood)
    k.box(x,2.278,-9.669,.067,.169,.463,cedar,K.wood,{skip:'u'})
  }
  for(let j=0;j<4;j++){
    const y=1.006+.458*j
    k.box(0,y,-9.988,2.316,.051,.311,cedar,K.wood,{skip:'u'})
    if(j===3)break
    for(let i=-5;i<=5;i++){
      const x=i*.19, t=(i+5+2*j)%5, h=.27+.023*((i+6+j)%4)
      k.box(x,y+.052,-9.978,.163,h,.189,dye[t],K.cloth,{s:.34*i})
      panel(x,y+.109,-9.877,.163,.029,ivory)
      panel(x,y+.153,-9.877,.163,.013,brass)
    }
  }
  k.box(0,.01,-9.949,2.388,.819,.464,walnut,K.wood)
  k.box(0,.829,-9.941,2.392,.062,.512,cedar,K.wood,{skip:'u'})
  obstacle(0,-9.937,2.409,.515,-.36,.904)
  for(const side of [-1,1]){
    const u=side*.565
    panel(u,.112,-9.706,1.041,.642,cedar,K.wood)
    diamond(u,.434,-9.696,.415,.217,walnut,K.wood)
    diamond(u,.434,-9.686,.295,.138,brass,K.iron)
    diamond(u,.434,-9.676,.226,.098,dye[2],K.cloth)
  }
  for(let i=0;i<5;i++){
    const x=.171+i*.186
    k.lathe(x,.889,-9.783,[[.071,0],[.071,.018],[.057,.021],[.057,.157],
      [.071,.162],[.071,.174],[.005,.174]],dye[i],K.cloth,9)
  }
  k.box(0,2.576,-9.854,1.882,.058,.209,bronze,K.iron,{skip:'u'})
  k.box(0,2.543,-9.854,1.699,.038,.089,0xffc580,K.glow,{skip:'u'})
  const [lx,lz]=world(0,-9.611)
  m.lamp(lx,lane.y+2.465,lz)
  k.frame()
  return threshold
}
