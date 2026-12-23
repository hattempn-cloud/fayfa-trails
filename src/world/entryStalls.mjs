import { cos, sin, rng } from '../core.mjs'
import { plan } from './bazaarPlan.mjs'
import { K } from './kit.mjs'

// Each row occupies 1024 x 128 texels. Match the aspect ratio of the
// timber boards in the lane so the Arabic lettering retains its shape.
const boards = [
  [6, 'زاد الدار', '#eddbc4', '#272936', '#a35745'],
  [7, 'آيس كريم', '#efb640', '#202a38', '#a32b32'],
  [11, 'ملابس شعبية', '#465769', '#fffbed', '#92a7ad'],
  [12, 'بنيّة', '#873e22', '#ffdf9e', '#512719'],
]
export function paintStalls(g) {
  const random = rng(7234)
  boards.forEach(([, title, bg, ink, rim], i) => {
    g.save()
    g.translate(0, i * 128)
    g.scale(1024 / 464, 1)
    g.fillStyle = bg
    g.fillRect(0, 0, 464, 128)
    for (let j = 0; j < 164; j++) {
      g.fillStyle = j % 3 ? 'rgba(51,22,9,.05)' : 'rgba(255,246,191,.14)'
      g.fillRect(random()*464, random()*126, 5+random()*67, .5+random())
    }
    g.strokeStyle = rim
    g.lineWidth = i === 1 ? 6 : 2.4
    g.strokeRect(6, 6, 452, 116)
    g.lineCap = 'round'
    for (const side of [1,-1]) {
      g.save()
      g.translate(side > 0 ? 46 : 418, 64)
      g.scale(side, 1)
      if (i === 0) {
        // Wheat ears on the pale timber panel.
        g.beginPath()
        g.moveTo(-8, -36)
        g.quadraticCurveTo(-8, 17, 23, 36)
        g.stroke()
        g.fillStyle = rim
        for (let a = 0; a < 5; a++) for (const e of [-1,1]) {
          g.beginPath()
          g.ellipse(-8+a*a*1.13+e*7, -30+a*12, 3, 8, .35+e*.65, 0, Math.PI*2)
          g.fill()
        }
      } else if (i === 1) {
        g.fillStyle = '#b9632b'
        g.beginPath()
        g.moveTo(-17,-2)
        g.lineTo(20,-2)
        g.lineTo(2,40)
        g.closePath()
        g.fill()
        for (const [x,y,r,c] of [[0,-14,21,'#ee8171'],[-7,-21,15,'#fff0ba'],[5,-31,9,'#fff7d7']]) {
          g.fillStyle = c
          g.beginPath()
          g.arc(x,y,r,0,Math.PI*2)
          g.fill()
        }
      } else if (i === 2) {
        g.fillStyle = ink
        for (const y of [-22,22]) g.fillRect(-24,y,4,4)
      } else if (side === 1) {
        g.rotate(.54)
        g.strokeStyle = ink
        g.lineWidth = 12
        for (let a = -1; a <= 1; a++) {
          g.beginPath()
          g.moveTo(-19, a*20)
          g.lineTo(19, a*20)
          g.stroke()
        }
      }
      g.restore()
    }
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.direction = 'rtl'
    g.fillStyle = ink
    g.font = '800 ' + [69,66,57,82][i] + 'px Cairo, sans-serif'
    if (i === 3) {
      g.shadowColor = '#3d211a'
      g.shadowOffsetY = 4
    }
    g.fillText(title, i === 3 ? 254 : 232, 61, i === 2 ? 396 : 330)
    g.restore()
  })
}

function bracket(m, b, x, f) {
  const k=m.k
  const timber = 0x8a5c3c, jute = 0xb78a53, bell = f + .627
  k.rod([x,0,f+.25],[x,2.99,f+.25],.071,timber,K.wood,10,.061)
  k.rod([x,2.91,f-.04],[x,2.91,f+.79],.071,timber,K.wood,10)
  k.rod([x,2.46,f+.28],[x,2.89,f+.52],.048,0x724632,K.wood,8)
  k.rod([x,2.92,bell],[x,2.67,bell],.008,0x45281a,K.iron)
  k.lathe(x,2.43,bell,[[.147,0],[.146,.045],[.117,.129],[.064,.202],[.016,.236]],
    jute,K.weave,16)
  for (const [r,y] of [[.147,0],[.126,.103],[.073,.19]])
    k.lathe(x,2.43+y,bell,[[r,0],[r+.005,.006],[r,.014]],0x835934,K.goods,16)
  k.lathe(x,2.424,bell,[[.004,0],[.041,.021],[.04,.063],[.009,.085]],0xffcd7c,K.glow,10)
  m.lamp(b.x+cos(b.yaw)*x+sin(b.yaw)*bell,b.y+2.44,b.z-sin(b.yaw)*x+cos(b.yaw)*bell)
}

// The loose edge of the cloth flares into shallow folds near its hem.
function table(k, x, z, w, pink) {
  const metal = 0x797776, cloth = pink ? 0xc21665 : 0xdeddd7
  for (const side of [-1,1]) {
    const u = x + side*(w/2-.083)
    for (const t of [-1,1]) {
      const sx = u + t*.016, sz = z + t*.169
      k.rod([sx,.023,sz],[sx,.741,z-t*.16],.014,metal,K.iron)
      k.rod([sx,.004,sz],[sx,.044,sz],.019,0x252426,K.goods)
    }
    k.rod([u-.04,.38,z],[u+.04,.38,z],.022,0x453e35,K.iron)
  }
  k.rod([x-w/2+.08,.65,z],[x+w/2-.08,.65,z],.016,metal,K.iron)
  k.box(x,.718,z,w,.04,.407,0x604434,K.wood,{skip:'u'})
  k.box(x,.753,z,w+.012,.014,.418,cloth,K.cloth)
  for (const side of [-1,1]) {
    const u = x+side*(w/2+.006)
    k.quad([u,.766,z-.209],[u,.766,z+.209],[u+side*.013,.433,z+.224],
      [u+side*.022,.491,z-.21],cloth,K.cloth)
  }
  const point = (i,t) => {
    const u = i/20, hem = .31+.05*cos(u*13)+.028*sin(i*1.47)
    return [x+(u-.5)*(w+.012+.027*t), .766-hem*t, z+.209+t*(.013+.016*sin(i*2.19))]
  }
  for (let i=0;i<20;i++) {
    k.quad(point(i,1),point(i+1,1),point(i+1,0),point(i,0),cloth,K.goods)
    const edge = (j,t) => { const p = point(j,t); p[2]+=.003; return p }
    k.quad(edge(i,.95),edge(i+1,.95),edge(i+1,.919),edge(i,.919),
      pink ? 0xf687a1 : 0xb8afa1,K.goods)
  }
}

function scarves(k, x, z, colors) {
  colors.forEach((tone,i) => {
    const u=x+.009*sin(i*3.5), v=z+.009*cos(i*2.6), y=.767+.039*i
    k.box(u,y,v,.242,.037,.263,tone,K.cloth)
    // A curved fold and two lines of embroidery on the end of each scarf.
    k.rod([u-.119,y+.018,v+.128],[u+.119,y+.018,v+.128],.019,tone,K.goods,8)
    for (const e of [-1,1])
      k.box(u+e*.094,y+.003,v+.146,.011,.031,.007,0xe8be72,K.goods)
  })
}

function wares(k, x, z, w, pink) {
  const dark = 0x23212a, gold = 0xe09a25, rose = 0xc43b66, teal = 0x297266
  scarves(k,x+w*.345,z,pink ? [teal,0xf2dcb3,0x614856,teal] : [rose,dark,gold,rose,0xd86420])
  scarves(k,x+w*.076,z+.029,pink ? [dark,0x8ca778,0xf2dcb3] : [dark,teal,0x753852,dark])
  const basket = x-w*.34
  k.lathe(basket,.767,z,[[.073,0],[.105,.032],[.128,.119],[.117,.125],[.102,.094],[.002,.09]],
    0xbc8a56,K.goods)
  for(let i=0;i<4;i++)
    k.lathe(basket,.80+i*.026,z,[[.107+i*.007,0],[.11+i*.007,.012]],
      i%2 ? 0x805332 : 0xd1aa6c,K.goods)
  for (const e of [-1,0,1])
    k.lathe(basket+e*.052,.857,z+.024*cos(e*3),[[.009,0],[.032,.024],[.018,.045],[.003,.046]],
      e ? 0x703728 : 0x96512a,K.goods,8)
  // Dallah with a long upswept spout, domed lid and arched handle.
  const u=x-.112,v=z-.083, brass=0xb48947
  k.lathe(u,.767,v,[[.047,0],[.068,.055],[.037,.13],[.057,.148],[.04,.172],[.008,.19],[.011,.214]],
    brass,K.iron)
  k.tube([[u-.039,.841,v,.027],[u-.082,.89,v,.017],[u-.115,.96,v,.008]],brass,K.iron)
  k.tube([[u+.033,.899,v,.009],[u+.082,.916,v,.011],[u+.084,.85,v,.01],[u+.047,.82,v,.009]],
    0x553725,K.wood,6)
  for (const e of [-1,1])
    k.lathe(u+e*.04,.767,z+.103,[[.021,0],[.033,.055],[.027,.055],[.019,.022],[.002,.022]],
      0xf5e3c3,K.goods,10)
}

export function entryStalls(m, signUv) {
  for (const [index,[id]] of boards.entries()) {
    const b = plan.shops[id], f = b.d/2, k = m.k.frame(b.x,b.y,b.z,b.yaw)
    k.box(0,2.395,f+.04,1.74,.50,.08,0x523521,K.wood,{skip:'u'})
    k.quad([-.85,2.41,f+.085],[.85,2.41,f+.085],[.85,2.88,f+.085],[-.85,2.88,f+.085],
      0xffffff,K.sign,signUv(2688+index*128,128))
    if (id!==6 && id!==11) continue
    const pink = id===6, w=Math.max(.98,Math.min(1.16,b.w/2-.69)), x=-.934-w/2, z=f+.54
    if (pink) bracket(m,b,-1.08,f)
    table(k,x,z,w,pink)
    wares(k,x,z,w,pink)
    solid(m,b,x,z,w,.448,.87)
  }
  const b=plan.shops[8], k=m.k.frame(b.x,b.y,b.z,b.yaw), x=b.w/2-.29, z=b.d/2+.524
  k.box(x,.004,z,.438,.698,.415,0x74442c,K.wood)
  k.box(x,.702,z,.424,.012,.40,0x211915,K.goods)
  for (const e of [-1,1]) {
    k.box(x,.692,z+e*.203,.485,.062,.046,0x936347,K.wood)
    k.box(x+e*.219,.692,z,.046,.062,.36,0x98684b,K.wood)
    k.box(x,.024,z+e*.209,.467,.056,.031,0x593b2c,K.wood)
  }
  solid(m,b,x,z,.474,.451,.754)
  k.frame()
}

function solid(m,b,x,z,w,d,h) {
  const c=cos(b.yaw),s=sin(b.yaw)
  m.solids.box(b.x+c*x+s*z,b.z-s*x+c*z,w/2,d/2,b.yaw,b.y,b.y+h)
}
