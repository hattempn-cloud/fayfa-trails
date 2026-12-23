import { PI, cos, sin } from '../core.mjs'
import { A, gatePoint, gateYaw } from './bazaarPlan.mjs'
import { K } from './kit.mjs'

// The three signs appear at 6–16 seconds in the visitor's walk. Paint
// each in the proportions of its backing board before packing the atlas.
export function paintRow(g) {
  const row = (i, w, color, draw) => {
    g.save()
    g.translate(0, i * 128)
    g.scale(1024 / w, 1)
    g.fillStyle = color
    g.fillRect(0, 0, w, 128)
    g.direction = 'rtl'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const label = (word, y, size, ink) => {
      g.font = '800 ' + size + 'px Cairo, Tahoma, sans-serif'
      g.fillStyle = ink
      g.fillText(word, w / 2, y, w - 20)
    }
    draw(w, label)
    g.restore()
  }
  row(0, 267, '#dca269', (w, label) => {
    const light = g.createRadialGradient(w / 2, 23, 12, w / 2, 27, 141)
    light.addColorStop(0, '#fff4db')
    light.addColorStop(.62, '#f8d5a5')
    light.addColorStop(1, '#c88f5b')
    g.fillStyle = light
    g.fillRect(0, 0, w, 128)
    g.fillStyle = '#633523'
    g.font = 'bold 64px "Traditional Arabic","Arabic Typesetting",Cairo,serif'
    g.fillText('رِواق', w / 2, 35, 189)
    label('للميفا والأكلات الشعبية', 76, 13.6, '#59301b')
    for (let x = 4; x < w - 4; x += 7) {
      g.fillRect(x, 3, 4, 2)
      g.fillRect(x, 122, 4, 2)
    }
    for (const side of [-1, 1]) {
      const x = w/2 + side*81
      g.fillRect(x, 76, side*42, 1.3)
      g.fillRect(w/2 + side*23, 92, 1, 20)
      g.beginPath()
      g.arc(x, 76.5, 2, 0, PI*2)
      g.fill()
    }
    // Coffee pot, platter and earthenware jar beneath the subheading.
    const symbol = (x, points) => {
      g.beginPath()
      for (const [a,b] of points) g.lineTo(w/2+x+a,101+b)
      g.closePath()
      g.fill()
    }
    symbol(-44,[[-5,7],[-3,-2],[-11,-7],[-4,-5],[0,-12],[3,-5],[8,-6],[6,1],[4,2],[6,7],[2,10],[-2,10]])
    symbol(0,[[-14,1],[-4,-3],[0,-8],[5,-3],[14,1],[8,7],[-8,7]])
    symbol(44,[[-4,-10],[4,-10],[4,-6],[9,-3],[6,8],[-6,8],[-9,-3],[-4,-6]])
    g.fillStyle = '#f2cd9f'
    g.fillRect(w/2-12,103,24,1.3)
    g.fillRect(w/2+37,100,14,1.7)
  })
  row(1, 336, '#bea382', (w, label) => {
    for (let i = 0; i < 75; i++) {
      g.fillStyle = i % 3 ? '#623f2511' : '#fff6cf23'
      g.fillRect(i * 97 % w, i * 47 % 128, 40 + i, 1.5)
    }
    const light = g.createRadialGradient(w/2,12,10,w/2,12,182)
    light.addColorStop(0,'#ffe5a0c4')
    light.addColorStop(1,'#be963400')
    g.fillStyle=light
    g.fillRect(0,0,w,128)
    for(let j=0;j<340;j++){
      g.fillStyle=j%4?'#4a270d1c':'#fff1cb88'
      g.fillRect(j*37%w,j*j*19%127,2+j%7,j%5)
    }
    g.shadowColor='#432e208f'
    g.shadowOffsetY=4
    g.shadowBlur=4
    label('لذائذ', 62, 97, '#211711')
  })
  row(2, 233, '#f2d8bd', (w, label) => {
    g.strokeStyle = '#9c6147'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(17, 5)
    g.lineTo(w - 17, 5)
    g.quadraticCurveTo(w - 16, 16, w - 5, 17)
    g.lineTo(w - 5, 111)
    g.quadraticCurveTo(w - 16, 112, w - 17, 123)
    g.lineTo(17, 123)
    g.quadraticCurveTo(16, 112, 5, 111)
    g.lineTo(5, 17)
    g.quadraticCurveTo(16, 16, 17, 5)
    g.stroke()
    label('الحزامي', 36, 45, '#281715')
    label('مستلزمات زراعية', 89, 25, '#281715')
  })
  // The red checked market cloth shares the fourth strip of the signs.
  row(3, 320, '#b52031', (w) => {
    for (let axis = 0; axis < 2; axis++) {
      for (let j = 0; j < w; j += 16) {
        g.fillStyle = '#38091077'
        g.fillRect(j, 0, 6, w)
        g.fillStyle = '#ffbfabbb'
        g.fillRect(j + 8, 0, 1.3, w)
      }
      g.translate(w, 0)
      g.rotate(PI / 2)
    }
  })
}

const masonry = 0x73675d, iron = 0x342b28, cedar = 0x804a30, beam = 0x563420
const pale = 0xd7cec4, brass = 0xa77b49

export function entryRow(m, signUv) {
  // x increases toward the gate and z projects away from the shop fronts.
  const [px, pz] = gatePoint(4.85, 0), yaw = gateYaw - PI / 2
  const k = m.k.frame(px, A, pz, yaw)
  const solid = (x, z, w, d, lo, hi) =>
    m.solids.box(...gatePoint(4.85 - z, x), w / 2, d / 2, yaw, A + lo, A + hi)
  const light = (x, y, z) => {
    const [a, b] = gatePoint(4.85 - z, x)
    m.lamp(a, A + y, b)
  }
  const uv = i => signUv(2176 + i * 128, 128)
  const board = (x, y, w, h, i) => {
    const l = x - w / 2, r = x + w / 2
    k.box(x, y - .022, .069, w + .05, h + .043, .123, i === 1 ? 0x967957 : beam, K.wood)
    k.quad([l,y,.134], [r,y,.134], [r,y+h,.134], [l,y+h,.134], pale, K.sign, uv(i))
  }
  const border = (l, r, y, z) => {
    const h = y + .156, span = (r - l) * 1.33
    k.box((l + r) / 2, y - .023, z - .058, r - l, .202, .108, iron, K.iron)
    k.quad([l,y,z], [r,y,z], [r,h,z], [l,h,z], pale, K.frieze, [[0,1],[span,1],[span,0],[0,0]])
  }
  border(-13.69, -1.11, 3.141, .057)
  board(-3.18, 2.477, 1.21, .58, 0)
  board(-7.08, 2.478, 1.375, .524, 1)
  for(const x of [-3.18,-7.08]){
    k.box(x,3.119,.037,.13,.117,.084,iron,K.iron)
    k.box(x,3.117,.182,.060,.046,.263,iron,K.iron)
    k.box(x,3.09,.276,.354,.044,.184,iron,K.iron,{skip:'u'})
    k.box(x,3.076,.278,.302,.017,.15,x===-3.18?0xffe1b8:0xffdb98,K.led,{skip:'u'})
    light(x,3.075,.369)
  }
  // Flush rectangular plates with a recessed circular light at pavement
  // level. Keep both clear of the folding shutters and the shop entrances.
  for(const x of [-4.99,-9.04]){
    const width=x===-4.99?.168:.29
    k.box(x,.015,.019,width,.207,.054,0xb3b2a6,K.iron)
    k.rod([x,.127,.042],[x,.127,.062],.055,0x554e42,K.iron,16,.049)
    k.rod([x,.127,.061],[x,.127,.068],.042,0xeff5fc,K.led,16,.001)
    for (const side of [-1,1])
      k.rod([x+side*width*.39,.192,.044],[x+side*width*.39,.192,.052],.006,iron,K.iron,5,.004)
  }
  // A black wall lantern tied to a crosspiece between the open shops.
  const lx = -5.22
  k.box(lx, -.38, -.111, .19, 3.91, .244, masonry, K.rubble)
  k.box(lx, 2.34, .063, .124, .697, .122, 0x473a30, K.wood)
  k.box(lx, 2.723, .111, .62, .096, .084, 0x523a2b, K.wood)
  k.rod([lx,2.81,.13], [lx,2.775,.357], .029, iron, K.iron)
  k.lathe(lx, 2.37, .308, [[.02,0],[.135,.039],[.126,.083]], iron, K.iron, 8)
  k.lathe(lx, 2.37, .308, [[.076,.081],[.099,.282]], 0xffcf87, K.glow, 8)
  k.lathe(lx, 2.37, .308, [[.139,.274],[.14,.314],[.051,.373],[.01,.416]], iron, K.iron, 8)
  for (const e of [-1, 1]) for (const d of [-1, 1])
    k.rod([lx+e*.068,2.435,.308+d*.068], [lx+e*.083,2.658,.308+d*.083], .009, iron, K.iron, 4)
  light(lx, 2.56, .385)
  // Two shuttered windows with the pale stone surrounds visible in the film.
  k.box(-4.50, 3.37, -1.55, 5.04, 3.245, 3.14, masonry, K.rubble, {s: 2.72})
  border(-7.012, -1.988, 6.24, .096)
  for (const e of [-1, 1]) {
    const x = -4.5 + e * 1.12
    k.box(x, 4.336, .055, .867, 1.234, .102, beam, K.wood)
    k.box(x, 4.407, .108, .74, 1.082, .04, 0x202226, K.iron)
    for (let j = -2; j <= 2; j++) k.box(x + j * .13, 4.41, .146, .019, 1.074, .025, iron, K.iron)
    for (const d of [-1, 1]) {
      const angle = d === e ? .54 : 1.35
      k.box(x + d * (.38 - .184 * cos(angle)), 4.416, .162 + .184 * sin(angle),
        .367, 1.067, .047, d === e ? 0x975642 : 0x734331, K.wood, {yaw: d * angle})
      k.box(x + d * .475, 5.32, .072, .088, .263, .119, pale, K.rubble)
    }
    k.box(x, 5.529, .085, 1.056, .11, .152, pale, K.rubble)
  }
  k.rod([-6.71,6.48,-.21], [-6.71,6.91,.175], .036, 0x898780, K.iron)
  k.box(-6.71, 6.906, .32, .158, .078, .502, 0xa5a39e, K.iron)

  // Recess the metal double door into a separate narrow wall return.
  const door = -10.7
  for (const [a,b,y] of [[-13.7,door-.94,-.6],[door-.94,door+.94,2.304],[door+.94,-8.87,-.6]]) {
    k.box((a+b)/2, y, -.15, b-a, 3.53-y, .30, masonry, K.rubble, {s:a})
  }
  solid(-11.285, -.15, 4.83, .3, -.6, 3.53)
  k.box(door, -.48, -.206, 1.90, 2.84, .113, 0x492c21, K.iron)
  k.box(door, 2.247, .013, 2.062, .128, .283, beam, K.wood)
  for (const e of [-1, 1]) {
    const x = door + e * .465, metal = 0x63331f
    k.box(x, -.082, -.143, .92, 2.375, .071, 0x895039, K.iron)
    for (const y of [.179,1.11,2.065]) k.box(x, y, -.078, .885, .038, .044, metal, K.iron)
    for (const d of [-1,1]) {
      k.box(x + d * .371, .015, -.082, .034, 2.232, .05, metal, K.iron)
      for (const h of [.659, 1.604]) {
        for (const f of [-1,1])
          k.rod([x + d * .345,h,-.053], [x,h + f * .427,-.053], .017, metal, K.iron, 5)
        k.rod([x,h,-.08], [x,h,-.025], .045, brass, K.iron, 8, .027)
      }
    }
    k.rod([door+e*.091,.959,-.032], [door+e*.091,1.163,-.032], .022, brass, K.iron, 7)
  }
  board(door, 2.382, 1.30, .711, 2)
  for (let j=-2;j<=2;j++) k.rod([door+.407*j,3.48,-.26], [door+.407*j,3.48,.61], .074, beam, K.bark, 5)

  for (const x of [-1.38, -13.21]) {
    k.rod([x,-.14,.181], [x,3.28,.181], .09, 0x815837, K.bark, 10)
    k.rod([x,3.18,-.14], [x,3.18,1.304], .093, beam, K.bark, 10)
    k.rod([x,2.513,.189], [x,3.166,.935], .065, beam, K.bark, 7)
    k.rod([x,3.192,1.147], [x,2.862,1.147], .014, iron, K.iron)
    k.lathe(x, 2.514, 1.147, [[.025,0],[.078,.065],[.046,.228]], 0xffcc87, K.glow, 12)
    k.lathe(x, 2.54, 1.147, [[.19,0],[.194,.048],[.14,.228],[.051,.34],[.01,.361]], 0xbe8851, K.basket, 18)
    for (let j=0;j<4;j++) {
      const r = .194 - j * .014
      k.lathe(x, 2.58 + .044*j, 1.147, [[r,0],[r,.013]], beam, K.wood, 18)
    }
    solid(x, .181, .192, .192, -.1, 3.34)
    light(x, 2.49, 1.147)
  }

  // Red checked table beside Riwaq, leaving its centre line open.
  const x = -2.11, z = .789, w = 1.29, d = .543
  for (const e of [-1,1]) {
    for (const f of [-1,1])
      k.rod([x+e*.493,.01,z+f*.24], [x+e*.46,.757,z-f*.21], .023, pale, K.iron)
    k.rod([x-.469,.195,z+e*.124], [x+.469,.195,z+e*.124], .017, pale, K.iron)
  }
  k.quad([x-w/2,.76,z+d/2], [x+w/2,.76,z+d/2], [x+w/2,.76,z-d/2], [x-w/2,.76,z-d/2],
    pale, K.sign, uv(3))
  for (const e of [-1,1]) {
    const zz = z + e*d/2, xx = x + e*w/2
    k.quad([x-e*w/2,.514,zz+.02*e], [x+e*w/2,.511,zz+.021*e],
      [x+e*w/2,.76,zz], [x-e*w/2,.76,zz], pale, K.sign, uv(3))
    k.quad([xx+.017*e,.52,z+e*d/2], [xx+.017*e,.51,z-e*d/2],
      [xx,.76,z-e*d/2], [xx,.76,z+e*d/2], pale, K.sign, uv(3))
  }
  solid(x,z,w,d,.01,.762)
  const boardX = -6.31
  for (const e of [-1,1]) {
    k.rod([boardX+e*.29,.004,.953], [boardX+e*.29,.862,.684], .023, pale, K.iron)
    k.rod([boardX+e*.29,.004,.445], [boardX+e*.29,.862,.684], .023, pale, K.iron)
  }
  k.quad([boardX-.29,.046,.945], [boardX+.29,.046,.945],
    [boardX+.29,.855,.69], [boardX-.29,.855,.69], 0xf1eadf, K.plaster)
  for (const [h,v] of [[.043,.942],[.852,.689]]) k.box(boardX,h,v,.61,.039,.042,0xb7a692,K.iron)
  solid(boardX, .70, .63, .535, .01, .87)
  k.lathe(-5.19, .022, .416, [[.15,0],[.21,.035],[.21,.737],[.217,.76],[.135,.766]], 0x988267, K.plaster, 16)
  k.lathe(-5.19, .022, .416, [[.137,.761],[.002,.761]], 0x352e25, K.iron, 16)
  solid(-5.19, .416, .416, .416, .01, .79)
  k.frame()
}
