import * as T from 'three'
import {
  V,
  C,
  cos,
  sin,
  hypot,
  TAU,
  PI,
  min,
  max,
  abs,
  floor,
  rng,
  atan2,
  mix,
  makeCanvas,
  clamp,
} from '../core.mjs'
import { Kit, K, kitMaterial } from './kit.mjs'
import { unfinished } from './unfinished.mjs'
import { footLight, ironwork, limeSurround, overhang, pebbles, sheet } from './shopFronts.mjs'
import { plantFig } from './fig.mjs'
import { gateApron } from './gateApron.mjs'
import { entryStalls, paintStalls } from './entryStalls.mjs'
import { entryRow, paintRow } from './entryRow.mjs'
import { gateStair } from './gateStair.mjs'
import { entryPassage, paintCentralShop } from './entryPassage.mjs'
import { basaltGate, paintPlaque, SIGN_HEIGHT as ROWS } from './basaltGate.mjs'
import { courtyard } from './courtyard.mjs'
import {taifHouse} from './taifHouse.mjs'
import {landing} from './landing.mjs'
import { plan, stairSteps, tree, fourSteps, A, inPoly } from './bazaarPlan.mjs'
const stone = [0xa3978a, 0x948a7f, 0xb0a28f, 0x9d8f7c, 0x8a827a].map((c) => C(c)),
  // Lime-washed ochre for a few upper storeys.
  ochre = [0xd9c9a8, 0xcdb48a, 0xc9a56f].map((c) => C(c)),
  // Varnished logs and the rust-orange paint of the metal doors.
  logs = [0x7f6349, 0x6f553e, 0x8b6f51].map((c) => C(c)),
  slat = [0x9c653b, 0x8d5932, 0xa77045].map((c) => C(c)),
  doors = [0x8f5830, 0x834d2a, 0x996338, 0x7a482b].map((c) => C(c)),
  woods = [0x8d633d, 0x7a5333, 0x9b7047, 0x694a33].map((c) => C(c)),
  paving = C(0x918f8d),
  iron = C(0x191a1c),
  warm = C(1, 0.55, 0.2)
const wares = [
  { ar: 'قهوة وهيل', en: 'COFFEE & CARDAMOM', kind: 'pots' },
  { ar: 'سلال وفخار', en: 'BASKETS & POTTERY', kind: 'baskets' },
  { ar: 'عسل وسمن', en: 'HONEY & GHEE', kind: 'jars' },
  { ar: 'ريحان وكاذي', en: 'BASIL & PANDANUS', kind: 'herbs' },
  { ar: 'حبوب وبهارات', en: 'GRAIN & SPICES', kind: 'sacks' },
  { ar: 'نسيج وتراث', en: 'WEAVING', kind: 'cloth' },
  { ar: 'تالقة', en: 'TALQAH', kind: 'pots' },
  { ar: 'حرف يدوية', en: 'HANDICRAFT', kind: 'baskets' },
]
// Generic signs written for this project. They name goods, not real shops.
function signSheet() {
  const t = new T.CanvasTexture(
    makeCanvas(1024, ROWS, (g, w) => {
      g.fillStyle = '#241a12'
      g.fillRect(0, 0, w, 1024)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      wares.forEach((s, i) => {
        const y = i * 128
        // Cream boards with notched corners and a rust-red line.
        g.fillStyle = ['#ecdcc2', '#e8d3b4', '#eedfca', '#e6d6c4'][i % 4]
        g.fillRect(2, y + 2, w - 4, 124)
        g.strokeStyle = ['#a65a36', '#8d4a2c', '#a65a36', '#75503a'][i % 4]
        g.lineWidth = 5
        const c = 24
        g.beginPath()
        for (const [px, py] of [[12, 12 + c], [12 + c, 12 + c], [12 + c, 12], [w - 12 - c, 12], [w - 12 - c, 12 + c], [w - 12, 12 + c],
          [w - 12, 116 - c], [w - 12 - c, 116 - c], [w - 12 - c, 116], [12 + c, 116], [12 + c, 116 - c], [12, 116 - c]])
          g.lineTo(px, y + py)
        g.closePath()
        g.stroke()
        g.fillStyle = '#3a2418'
        g.direction = 'rtl'
        g.font = '700 62px Cairo, sans-serif'
        g.fillText(s.ar, w * 0.67, y + 62)
        g.direction = 'ltr'
        g.font = '600 32px Outfit, sans-serif'
        g.fillText(s.en, w * 0.25, y + 66)
      })
      paintPlaque(g)
      for (const [top,paint] of [[1664,paintCentralShop],[2176,paintRow],[2688,paintStalls]]) {
        g.save()
        g.translate(0,top)
        g.beginPath()
        g.rect(0,0,1024,512)
        g.clip()
        paint(g)
        g.restore()
      }
    })
  )
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  t.flipY = false
  return t
}

const signUv = (y, h) => [
  [0, (y + h) / ROWS],
  [1, (y + h) / ROWS],
  [1, y / ROWS],
  [0, y / ROWS],
]
export class Market {
  constructor(ground, solids) {
    this.group = new T.Group()
    this.group.name = 'Al Nafiah market'
    this.solids = solids
    this.ground = ground
    this.lamps = []
    this.seats = []
    const r = (this.r = rng(90210))
    for (let i = 0; i < 5; i++) r()
    this.k = new Kit()
    this.paving()
    plan.shops.forEach((b, i) => this.shop(b, i))
    this.gate()
    this.edges()
    this.square()
    this.lookout()
    this.stringLights()
    const material = (this.material = kitMaterial(signSheet()))
    this.group.add(this.k.mesh(material))
    this.k = null
    this.fig()
    this.centre = V(-2, A, 80)
  }
  lamp(x, y, z) {
    this.lamps.push({ position: V(x, y, z), visible: true })
  }
  paving() {
    const k = this.k.frame()
    const fan = (poly, y, kind, paint) => {
      const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length,
        cz = poly.reduce((s, p) => s + p[1], 0) / poly.length
      const o = k.v(cx, y, cz, 0, 1, 0, paint, cx, cz, kind)
      const ids = poly.map(([x, z]) => k.v(x, y, z, 0, 1, 0, paint, x, z, kind))
      ids.forEach((id, i) => k.i.push(o, ids[(i + 1) % ids.length], id))
    }
    const skirt = (poly, y, drop) => {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i],
          b = poly[(i + 1) % poly.length]
        k.quad(
          [a[0], y - drop, a[1]],
          [b[0], y - drop, b[1]],
          [b[0], y, b[1]],
          [a[0], y, a[1]],
          stone[i % 3],
          K.rubble
        )
      }
    }
    for (const s of plan.squares) {
      if (s.name === 'lookout') {
        // Triangulate the concave inside corner. The rectangular cut-out
        // must stay empty in both the collision map and the visible slab.
        const face=T.ShapeUtils.triangulateShape(s.poly.map(([x,z])=>new T.Vector2(x,z)),[])
        const ids=s.poly.map(([x,z])=>k.v(x,s.y,z,0,1,0,C(0x99948b),x,z,K.plaster))
        for(const [a,b,c] of face)k.i.push(ids[a],ids[c],ids[b])
      } else fan(s.poly,s.y,K.flags,paving)
      skirt(s.poly, s.y, 6)
    }
    for (const l of plan.lanes) {
      const [a, b] = l.pts,
        L = hypot(b[0] - a[0], b[1] - a[1]),
        dx = (b[0] - a[0]) / L,
        dz = (b[1] - a[1]) / L,
        h = l.w / 2 + 0.2
      const poly = [
        [a[0] - dz * h, a[1] + dx * h],
        [a[0] + dz * h, a[1] - dx * h],
        [b[0] + dz * h, b[1] - dx * h],
        [b[0] - dz * h, b[1] + dx * h],
      ]
      // Round the bends with a disc at the inner end.
      fan(poly, l.y+.006, K.flags, paving)
      const cut = (p) =>
        plan.stairs.some(
          (s) =>
            hypot(s.from[0] - p[0], s.from[1] - p[1]) < 0.4 || hypot(s.to[0] - p[0], s.to[1] - p[1]) < 0.4
        )
      for (const p of [a, b])
        if (!cut(p) && !(l===plan.lanes[0] && p===a))
          fan(
            Array.from({ length: 14 }, (_, i) => [
              p[0] + cos((i / 14) * TAU) * h,
              p[1] + sin((i / 14) * TAU) * h,
            ]),
            l.y - 0.001,
            K.flags,
            paving
          )
      skirt(poly, l.y, 5)
    }
    for (const s of plan.stairs) {
      const { n, rise } = stairSteps(s),
        L = hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]),
        run = L / n,
        yaw = atan2(s.to[0] - s.from[0], s.to[1] - s.from[1])
      k.frame(s.from[0], s.lo, s.from[1], yaw)
      for (let i = 0; i < n; i++) {
        const top = rise * (i + 1)
        k.box(
          0,
          top - rise - 0.4,
          run * (i + 0.5),
          s.w + 0.14,
          rise + 0.4,
          run + 0.03,
          stone[(i * 7) % 5].clone().multiplyScalar(1.08),
          s===fourSteps ? K.rubble : i % 3 ? K.rubble : K.plaster,
          { skip: 'b' }
        )
      }
      if(s===fourSteps) {
        for(let i=0;i<n;i++){
          const z=(i+.5)*run, y=rise*(i+1)
          k.box(0,y-.029,z-.008,s.w+.112,.042,run+.007,0xa39d92,K.plaster)
          k.box(0,y-.044,i*run-.023,s.w+.11,.038,.016,0x655953,K.rubble)
          for(let j=1;j<5;j++)k.box((j-2.5)*.61+(i%2)*.15,y+.012,z,.009,.002,run-.014,0x605c59,K.goods)
        }
        for(const side of [-1,1]){
          const x=side*(s.w*.5+.19)
          for(let i=0;i<n;i++){
            const z=(i+.5)*run,h=(i+1)*rise+.235
            k.box(x,-1.7,z,.342,h+1.7,run,.5<side?0x7c756b:0x73695e,K.rubble)
            k.box(x,h,z,.396,.064,run-.005,0xb6a998,K.plaster)
          }
          this.solids.wall(s.from[0],s.from[1]-x,s.to[0],s.to[1]-x,.18,s.lo-1,s.hi+.32)
        }
        continue
      }
      // Stone cheeks and a wooden handrail.
      for (const e of [-1, 1]) {
        const x = e * (s.w / 2 + 0.17),
          H = s.hi - s.lo
        k.quad(
          [x - 0.15, -2, 0],
          [x - 0.15, -2, L],
          [x - 0.15, H + 0.42, L],
          [x - 0.15, 0.42, 0],
          stone[1],
          K.rubble
        )
        k.quad(
          [x + 0.15, -2, L],
          [x + 0.15, -2, 0],
          [x + 0.15, 0.42, 0],
          [x + 0.15, H + 0.42, L],
          stone[1],
          K.rubble
        )
        k.quad(
          [x - 0.15, 0.42, 0],
          [x - 0.15, H + 0.42, L],
          [x + 0.15, H + 0.42, L],
          [x + 0.15, 0.42, 0],
          stone[2],
          K.rubble
        )
        k.quad(
          [x - 0.15, -2, 0],
          [x - 0.15, 0.42, 0],
          [x + 0.15, 0.42, 0],
          [x + 0.15, -2, 0],
          stone[1],
          K.rubble
        )
        k.rod([x, 1.1, 0.1], [x, H + 1.1, L - 0.1], 0.052, logs[2], K.bark, 8)
        // Upright slats between the cheek and the round handrail.
        const count = Math.round(L / 0.15)
        for (let q = 1; q < count; q++) {
          const t = q / count
          k.box(x, t * H + 0.36, t * L, 0.034, 0.7, 0.075, slat[q % 3], K.wood)
        }
        for (let q = 0; q <= 3; q++) {
          const t = 0.03 + (q / 3) * 0.94
          k.rod([x, t * H + 0.3, t * L], [x, t * H + 1.1, t * L], 0.04, woods[1], K.wood)
        }
        const c = cos(yaw),
          si = sin(yaw)
        this.solids.wall(
          s.from[0] + c * x,
          s.from[1] - si * x,
          s.to[0] + c * x,
          s.to[1] - si * x,
          0.16,
          s.lo - 2,
          s.hi + 0.5
        )
      }
    }
  }
  // Low stone parapet with a painted frieze.
  rail([ax, az], [bx, bz], y, h = 0.92) {
    const L = hypot(bx - ax, bz - az)
    if (L < 0.2) return
    const yaw = atan2(-(bz - az), bx - ax),
      k = this.k.frame((ax + bx) / 2, y, (az + bz) / 2, yaw)
    k.box(0, -0.5, 0, L + 0.1, h + 0.2, 0.34, stone[0], K.rubble, { s: ax })
    for (const s of [1, -1])
      k.quad(
        [(-s * L) / 2, h - 0.38, s * 0.18],
        [(s * L) / 2, h - 0.38, s * 0.18],
        [(s * L) / 2, h - 0.06, s * 0.18],
        [(-s * L) / 2, h - 0.06, s * 0.18],
        stone[0],
        K.frieze,
        [
          [0, 0],
          [L, 0],
          [L, 1],
          [0, 1],
        ]
      )
    k.box(0, h - 0.06, 0, L + 0.16, 0.1, 0.44, stone[2], K.plaster)
    this.solids.wall(ax, az, bx, bz, 0.2, y - 1, y + h + 0.05)
  }
  shop(b, id) {
    if (b.entry) return // The shop facing the gate has separate detailing.
    const r = this.r,
      k = this.k.frame(b.x, b.y, b.z, b.yaw)
    const w = b.w,
      d = b.d,
      f = d / 2
    const main = b.lane <= 3 || b.lane===7 || b.lane===15
    // The lower lane is the plastered passage of the photographs.
    const covered = b.lane >= 10 && b.lane <= 13
    const tall = r() < 0.34 && b.lane !== 20 && b.lane !== 4 && !main && !covered ? 1 : 0
    let
      h = 3.25 + r() * 0.5,
      // Every front in the visitor clips is split slate. The draw stays, so
      // the rest of the seeded street does not change.
      finish = r() < 2 ? K.rubble : K.mud,
      body = stone[floor(r() * 3)].clone().multiplyScalar(0.86 + r() * 0.24),
      wood = woods[floor(r() * 4)]
    if(main) body.copy(C([0x807873,0x8d8176,0x857464,0x897864][id%4]))
    if(covered) { finish = K.mud; body.copy(C([0x9a6f50,0x946a4c,0xa07657][id%3])) }
    const doorRatio = .36 + r() * .12, ow = main ? 1.7 : covered ? min(1.36,w*.4) : clamp(w * doorRatio,1.5,2.2),
      oh = 2.25,
      ox = (r() - 0.5) * (main || covered ? 0 : w - ow - 1.3),
      deep = 1.9
    const c = cos(b.yaw),
      s = sin(b.yaw),
      at = (u, v) => [b.x + c * u + s * v, b.z - s * u + c * v]
    const ware = wares[b.lane===20 && b.x<0 && b.z>88 ? 6 : [0,1,2,3,4,5,7][(id*5+3)%7]]
    // Shell around an open front room.
    const l0 = -w / 2,
      l1 = ox - ow / 2,
      r0 = ox + ow / 2,
      r1 = w / 2
    const solid = (a, e, z0, z1, y0, y1) => {
      k.box((a + e) / 2, y0, (z0 + z1) / 2, e - a, y1 - y0, z1 - z0, body, finish, { s: a + id * 3.7 })
    }
    solid(l0, l1, -f, f, -3, h)
    solid(r0, r1, -f, f, -3, h)
    solid(l1, r0, -f, f - deep, -3, h)
    k.box(ox, oh, f - deep / 2, ow, h - oh, deep, body, finish, {
      s: id,
      skip: 'u',
    })
    // Continue the same floor to the lane or the actual edge of the plaza.
    // The three probes include both jambs on oblique and polygonal frontages.
    const lane = b.lane===20 ? null : plan.lanes[b.lane]
    const square = plan.squares.find((q) => q.name === 'square')
    const onPath = (x, z) => {
      if (!lane) return inPoly(x, z, square.poly)
      if (b.lane===0) return true // the full court extends to both recessed shop fronts
      const [a, end] = lane.pts, u = end[0] - a[0], v = end[1] - a[1]
      const t = clamp(((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v))
      return hypot(x - a[0] - t * u, z - a[1] - t * v) < lane.w / 2 + 0.16
    }
    let apron = 0.13
    for (const offset of [-ow * 0.49, 0, ow * 0.49]) {
      for (let reach = 0; reach <= 3; reach += 0.04) {
        if (!onPath(...at(ox + offset, f + reach))) continue
        apron = max(apron, reach + 0.09)
        break
      }
    }
    const length = deep + apron, mid = f - deep + length / 2
    const [fx, fz] = at(ox, mid)
    k.box(ox, -0.18, mid, ow, 0.20, length, paving, K.flags)
    k.box(ox, -3.9, mid, ow, 3.72, length, stone[1], K.rubble, { skip: 't' })
    // Only the slab is walkable. The lintel and roof are well above the
    // avatar and must not become steps when approaching from the lane.
    this.solids.box(fx, fz, ow / 2, length / 2, b.yaw, b.y - 3.9, b.y + 0.02)
    this.thresholds ??= []
    this.thresholds.push({ x: fx, z: fz, c, s, hw: ow / 2, hd: length / 2, y: b.y + 0.02 })
    for (const [a, e, z0, z1] of [
      [l0, l1, -f, f],
      [r0, r1, -f, f],
      [l1, r0, -f, f - deep],
    ]) {
      const [x, z] = at((a + e) / 2, (z0 + z1) / 2)
      this.solids.box(x, z, (e - a) / 2, (z1 - z0) / 2, b.yaw, b.y - 3, b.y + h + 0.5)
    }
    // Door leaves folded back against the wall, frame and lintel logs.
    const paint = doors[id % 4], log = logs[id % 3]
    if (covered) limeSurround(k, ox, f, ow - 0.01, oh, id)
    else k.rod([ox - ow / 2 - 0.34, oh + 0.09, f + 0.06], [ox + ow / 2 + 0.3, oh + 0.11, f + 0.05], 0.115, log, K.bark, 9, 0.1)
    for (const e of [-1, 1]) {
      if (main || covered) {
        k.box(ox + e * (ow / 2 + 0.05), 0, f + 0.03, 0.13, oh, 0.16, wood, K.wood)
        const leaf = ow / 2 - 0.04,
          a = .032+.043*r()
        k.box(
          ox + e * (ow / 2 + 0.06 + (leaf / 2) * cos(a)),
          0.05,
          f + 0.1 + (leaf / 2) * sin(a),
          leaf,
          oh - 0.12,
          0.055,
          sheet[id % 4],
          K.enamel,
          { yaw: -e * a }
        )
        // Brown sheet-metal folding panels with raised ironwork and hinge pins.
        const u=ox+e*(ow/2+.06+(leaf/2)*cos(a)), v=f+.1+leaf/2*sin(a)
        const panel=(dx,y,h,w,t,z0,color,kind=K.iron)=>k.box(u+dx*cos(a)-e*z0*sin(a),y,
          v+e*dx*sin(a)+z0*cos(a),w,h,t,color,kind,{yaw:-e*a})
        const rim=C(sheet[id%4]).multiplyScalar(.82)
        for(const side of [-1,1]) panel(side*(leaf/2-.02),.05,oh-.12,.036,.026,.028,rim,K.enamel)
        for(const level of [.064,2.127])panel(0,level,.032,leaf,.03,.031,rim,K.enamel)
        const on=(q,y,out)=>{
          const dx=q-leaf/2, z0=out+.0275
          return [u+dx*cos(a)-e*z0*sin(a),y+.07,v+e*dx*sin(a)+z0*cos(a)]
        }
        ironwork(k,on,leaf,oh-.19,covered?2:id%2,rim)
        for(const y of [.27,1.123,1.956]){
          panel(-e*.39,y,.088,.036,.052,.04,0x382b25)
          panel(-e*.345,y+.017,.042,.11,.018,.036,0x704122)
        }
        panel(e*.322,.97,.122,.044,.033,.052,0x523624)
        panel(e*.268,1.039,.024,.13,.034,.081,0x362422)
        continue
      }
      k.box(ox + e * (ow / 2 + 0.03), 0, f + 0.02, 0.09, oh, 0.13, paint, K.enamel)
      this.leaf(k, ox + e * (ow / 2 + 0.06), f + 0.1, e, 0.28 + r() * 0.5, ow / 2 - 0.04, oh - 0.12, paint, id % 3 === 0)
    }
    this.goods(k, ware.kind, ox, ow, f - deep, wood)
    if (covered) {
      // Plaster to the soffit, a lantern on each pier and a light in its foot.
      if (b.side < 0) overhang(this, k, b, h, 1.3, body, at)
      else {
        k.box(0, h, 0, w + .06, .16, d + .06, stone[2], K.plaster)
        for (let i = 0, n = Math.round(w / .42); i < n; i++) {
          const x = l0 + (w * (i + .5)) / n, half = w / n / 2
          k.quad([x-half,h-.1,f+.02],[x,h-.42,f+.02],[x,h-.42,f+.021],[x+half,h-.1,f+.02],0xe8e1d5,K.plaster)
        }
      }
      const pier = ox + ow + .3
      if (pier < w / 2 - .06) {
        this.lantern(k, pier, 2.02, f + .14)
        const [u, v] = at(pier, f + .55)
        this.lamp(u, b.y + 2.3, v)
      }
      footLight(this, k, min(w / 2 - .13, pier), f, at)
      return
    }
    // The approach uses stone-clad shop fronts under the upper houses.
    // Leave the first four shops clear of generic awnings and flags.
    if (b.lane===0) {
      k.box(0,h,0,w,.19,d,0x696255,K.rubble)
      if(b.side<0)k.box(0,oh+.14,f+.04,ow+.8,.12,.2,0x493126,K.bark)
      this.hooks ??= []
      return
    }
    // Row of protruding beams, coping and frieze.
    const beams = main && id%3 ? 0 : floor(w / 0.75)
    for (let i = 0; i < beams; i++) {
      const x = l0 + (w * (i + 0.5)) / beams
      k.rod([x, h - 0.42, f - 0.2], [x, h - 0.44, f + 0.3 + r() * 0.1], 0.07, 0x3b2a20, K.bark, 7)
    }
    const band = r() < 0.6
    k.box(0, h, 0, w + 0.06, 0.34, d + 0.06, band ? stone[2] : body, band ? K.plaster : finish)
    if (main && (b.lane === 3 || b.lane === 7)) pebbles(k, l0, r1, h + .01, f + .045)
    else if (band || main)
      k.quad(
        [l0, h + 0.02, f + 0.045],
        [r1, h + 0.02, f + 0.045],
        [r1, h + 0.173, f + 0.045],
        [l0, h + 0.173, f + 0.045],
        stone[0],
        K.frieze,
        [
          [0, 0],
          [w, 0],
          [w, 1],
          [0, 1],
        ]
      )
    if (tall) {
      const H = 2.85,
        back = 0.5 + r() * 0.7
      k.box(
        0,
        h,
        -back / 2,
        w - 0.1,
        H,
        d - back,
        r() < 0.5 ? ochre[id % 3] : body,
        r() < 0.5 ? K.plaster : finish,
        { s: id }
      )
      const n = w > 4.6 ? 2 : 1
      for (let i = 0; i < n; i++) {
        const x = n === 1 ? 0 : (i - 0.5) * w * 0.46,
          zz = f - back + 0.03
        k.box(x, h + 0.95, zz, 0.84, 1.15, 0.06, C(0x0d0f12), K.iron)
        for (const e of [-1, 1]) k.box(x + e * 0.62, h + 0.93, zz + 0.06, 0.42, 1.2, 0.05, wood, K.wood)
        k.box(x, h + 0.84, zz + 0.08, 1.04, 0.1, 0.24, stone[2], K.plaster)
      }
      k.box(0, h + H, -back / 2, w, 0.25, d - back + 0.1, stone[2], K.plaster)
      const [x, z] = at(0, -back / 2)
      this.solids.box(x, z, w / 2, (d - back) / 2, b.yaw, b.y + h, b.y + h + H)
    }
    // A log post against the pier carries a beam, a strut and a woven lamp.
    const side = r1 - r0 > l1 - l0 ? (r0 + r1) / 2 + 0.05 : (l0 + l1) / 2 - 0.05,
      y = 2.95,
      reach = 0.95
    if([4,6,8,11,14].includes(id)) return
    k.rod([side, -0.05, f + 0.05], [side + 0.02, y + 0.02, f + 0.05], 0.1, log, K.bark, 9, 0.088)
    k.rod([side, y, f - 0.12], [side, y + 0.05, f + reach + 0.1], 0.092, log, K.bark, 9, 0.084)
    k.rod([side, y - 0.72, f + 0.08], [side, y - 0.02, f + reach * 0.66], 0.055, log, K.bark, 7)
    const [sx,sz] = at(0,f+.1)
    this.hooks ??= []
    this.hooks.push({b,p:[sx,b.y+3.53,sz]})
    this.bell(k, side, y, f + reach - 0.1, 0.24 + r() * 0.16)
    // Wall lantern on the other pier, sign over the door.
    const other = side > 0 ? (l0 + l1) / 2 : (r0 + r1) / 2
    if (abs(other) < w / 2 - 0.15) this.lantern(k, other, 2.05, f + 0.14)
    if (r() < 0.72 && !main) {
      const sw = min(2.3, ow + 0.7),
        sy = oh + 0.28
      k.box(ox, sy - 0.02, f + 0.05, sw + 0.08, sw / 8 + 0.04, 0.07, wood, K.wood)
      k.quad(
        [ox - sw / 2, sy, f + 0.09],
        [ox + sw / 2, sy, f + 0.09],
        [ox + sw / 2, sy + sw / 8, f + 0.09],
        [ox - sw / 2, sy + sw / 8, f + 0.09],
        paving,
        K.sign,
        signUv(wares.indexOf(ware) * 128, 128)
      )
    }
    if (r() < 0.5 && !main) this.planter(k, side > 0 ? l0 + 0.55 : r1 - 0.55, f + 0.16, 0.72)
  }
  // One painted metal door leaf, hinged at x, z and turned away from the wall.
  leaf(k, x, z, e, a, w, h, paint, grille) {
    const part = (d, wide, y, high, thick, c, kind = K.enamel) =>
      k.box(x + e * d * cos(a), y, z + d * sin(a), wide, high, thick, c, kind, { yaw: -e * a })
    const on = (d, y, out) => [x + e * (d * cos(a) - out * sin(a)), y, z + d * sin(a) + out * cos(a)]
    const rim = paint.clone().multiplyScalar(0.84)
    part(w / 2, w, 0.05, h, 0.03, paint)
    for (const d of [0.035, w - 0.035]) part(d, 0.07, 0.05, h, 0.058, rim)
    for (const y of [0.05, h * 0.43, h - 0.02]) part(w / 2, w - 0.12, y, 0.07, 0.056, rim)
    for (const y of [0.3, h - 0.26]) k.rod(on(-0.004, y, 0), on(-0.004, y + 0.12, 0), 0.024, iron, K.iron, 6)
    for (const s of [-1, 1]) {
      k.rod(on(w - 0.16, h * 0.5, s * 0.045), on(w - 0.05, h * 0.5, s * 0.045), 0.012, iron, K.iron, 5)
      k.rod(on(w - 0.1, h * 0.5 - 0.06, s * 0.05), on(w - 0.1, h * 0.5 + 0.06, s * 0.05), 0.01, iron, K.iron, 5)
      if (!grille) continue
      // Scrolled ironwork over the upper panel of some shops.
      const y0 = h * 0.43 + 0.07, y1 = h - 0.02, n = 3
      for (let i = 1; i < n; i++) k.rod(on((w * i) / n, y0, s * 0.03), on((w * i) / n, y1, s * 0.03), 0.011, rim, K.enamel, 4)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 3; j++) {
          const cx = (w * (i + 0.5)) / n, cy = mix(y0, y1, (j + 0.5) / 3), R = min(w / n, (y1 - y0) / 3) * 0.44
          k.tube(
            Array.from({ length: 9 }, (_, q) => [...on(cx + cos((q / 8) * TAU) * R, cy + sin((q / 8) * TAU) * R * 1.12, s * 0.032), 0.01]),
            rim, K.enamel, 4
          )
        }
    }
  }
  // Coiled wicker bell, as hung from the log posts.
  bell(k, x, y, z, drop, size = 1) {
    k.rod([x, y, z], [x, y - drop, z], 0.012, 0x8a6f48, K.cloth, 5)
    const top = y - drop, rows = []
    for (let i = 0; i <= 14; i++) {
      const t = i / 14
      rows.push([size * (0.045 + 0.205 * t ** 0.62 + (i % 2 ? 0.008 : -0.004)), -0.42 * t * size])
    }
    rows.push([0.236 * size, -0.42 * size], [0.05 * size, -0.03 * size])
    k.lathe(x, top, z, rows.reverse(), 0xbd9161, K.weave, 16)
    k.lathe(x, top, z, [[0.02, -0.01], [0.05, 0], [0.045, 0.05], [0.01, 0.07]], 0x9b7746, K.cloth, 8)
    k.lathe(x, top - 0.31 * size, z, [[0.004, 0], [0.042, 0.035], [0.036, 0.09], [0.015, 0.13]], warm, K.glow, 8)
    // The pale lining catches the bulb and shows as a white ring from below.
    k.lathe(x, top - 0.4 * size, z, [[0.232 * size, 0], [0.205 * size, 0.1 * size], [0.05 * size, 0.3 * size]], 0x6e6250, K.glow, 16)
    const p = V(x, top - 0.34 * size, z).applyMatrix4(k.at)
    this.lamp(p.x, p.y, p.z)
  }
  // Free-standing log post. The beam points towards (tx, tz).
  post(x, z, y, tx, tz) {
    const log = logs[abs(Math.round(x * 7 + z * 3)) % 3],
      k = this.k.frame(x, y, z, atan2(tx - x, tz - z))
    k.tube([[0, -0.9, 0, 0.12], [0.015, 1, 0.01, 0.112], [-0.01, 2, -0.008, 0.106], [0, 3.02, 0, 0.1]], log, K.bark, 10)
    k.rod([0, 2.98, -0.42], [0, 3.05, 1.16], 0.102, log, K.bark, 10, 0.092)
    for (const [q, r] of [[-0.42, 0.1], [1.16, 0.091]])
      k.rod([0, 2.98 + (q + 0.42) * 0.0443, q - 0.006], [0, 2.98 + (q + 0.42) * 0.0443, q + 0.006], r, 0xb98a5e, K.plaster, 10, 0.001)
    k.rod([0, 2.18, 0.07], [0, 2.94, 0.76], 0.066, log, K.bark, 8)
    // Rope wound around the beam where the lamp hangs.
    k.rod([0, 3.035, 0.88], [0, 3.04, 0.97], 0.108, 0xc7b084, K.cloth, 10)
    this.bell(k, 0, 2.95, 0.925, 0.22)
    this.solids.disc(x, z, 0.13, y - 1, y + 3)
  }
  // Orange-brown slat fence with a round handrail around the tree square.
  slats([ax, az], [bx, bz], y, h = 1) {
    const L = hypot(bx - ax, bz - az)
    if (L < 0.2) return
    const k = this.k.frame((ax + bx) / 2, y, (az + bz) / 2, atan2(-(bz - az), bx - ax)),
      bays = Math.ceil(L / 1.7),
      n = Math.round(L / 0.135)
    k.box(0, -0.5, 0, L + 0.1, 0.62, 0.3, stone[0], K.rubble, { s: ax })
    for (let i = 0; i <= bays; i++) k.box((i / bays - 0.5) * L, 0, 0, 0.1, h + 0.02, 0.1, slat[1], K.wood)
    for (let i = 0; i < n; i++) k.box(((i + 0.5) / n - 0.5) * L, 0.2, 0, 0.078, h - 0.27, 0.03, slat[i % 3], K.wood, { s: i * 0.31 })
    for (const q of [0.24, h - 0.16]) k.box(0, q, 0.032, L, 0.07, 0.035, slat[1], K.wood)
    k.rod([-L / 2 - 0.05, h + 0.04, 0], [L / 2 + 0.05, h + 0.04, 0], 0.058, slat[2], K.bark, 9)
    this.solids.wall(ax, az, bx, bz, 0.2, y - 1, y + h + 0.05)
  }
  pendant(k, x, y, z, drop) {
    k.rod([x, y, z], [x, y - drop, z], 0.008, iron, K.iron, 4)
    const rim=C(0x574330), light=C(0xefce8d)
    // A dark filigree cage around a small frosted amber lamp.
    const base=y-drop-.37
    k.lathe(x,base,z,[[.01,0],[.095,.043],[.135,.067],[.136,.26],[.09,.315],[.02,.37]],light,K.glow,10)
    k.lathe(x,base,z,[[.005,-.045],[.048,-.012],[.043,.017],[.141,.048],[.147,.078]],rim,K.iron,10)
    k.lathe(x,base,z,[[.15,.246],[.15,.266],[.077,.337],[.035,.356],[.015,.392]],rim,K.iron,10)
    for(let i=0;i<10;i++) {
      const a=i*TAU/10, X=x+cos(a)*.136,Z=z+sin(a)*.136
      k.rod([X,base+.061,Z],[X,base+.262,Z],.008,rim,K.iron,4)
    }
    const p = V(x, y - drop - 0.2, z).applyMatrix4(k.at)
    this.lamp(p.x, p.y, p.z)
  }
  lantern(k, x, y, z) {
    // Black hurricane lantern on a curved arm and a wall plate.
    const wall = z - 0.14, c = wall + 0.27
    k.box(x, y - 0.06, wall + 0.015, 0.12, 0.5, 0.03, iron, K.iron)
    k.tube([[x, y + 0.1, wall + 0.02, 0.016], [x, y + 0.3, wall + 0.06, 0.016], [x, y + 0.47, wall + 0.17, 0.015],
      [x, y + 0.48, c - 0.01, 0.014], [x, y + 0.42, c, 0.012]], iron, K.iron, 6)
    k.lathe(x, y, c, [[0.01, 0], [0.078, 0.004], [0.088, 0.03], [0.08, 0.065], [0.045, 0.08]], iron, K.iron, 10)
    k.lathe(x, y + 0.075, c, [[0.044, 0], [0.07, 0.045], [0.066, 0.11], [0.044, 0.17]], 0xffd9a0, K.glow, 10)
    k.lathe(x, y + 0.24, c, [[0.075, 0], [0.06, 0.03], [0.034, 0.05], [0.036, 0.1], [0.055, 0.105], [0.01, 0.14]], iron, K.iron, 10)
    for (const e of [-1, 1])
      k.tube([[x + e * 0.07, y + 0.05, c, 0.009], [x + e * 0.098, y + 0.14, c, 0.009], [x + e * 0.09, y + 0.25, c, 0.009],
        [x + e * 0.03, y + 0.36, c, 0.009]], iron, K.iron, 5)
    k.tube(Array.from({ length: 7 }, (_, i) => [x + cos((i / 6) * PI) * 0.05, y + 0.35 + sin((i / 6) * PI) * 0.075, c, 0.005]), iron, K.iron, 4)
  }
  planter(k, x, z, w) {
    const r = this.r
    // Half-round trough against the wall with a rim of white pebbles.
    const R = w * 0.5
    k.lathe(x, -0.05, z, [[R * 0.98, 0], [R, 0.42], [R + 0.03, 0.44], [R + 0.03, 0.5], [R - 0.07, 0.5], [R - 0.08, 0.44], [0.001, 0.45]], stone[2], K.rubble, 16)
    for (let i = 0; i <= 13; i++) {
      const a = (i / 13) * PI
      k.lathe(x + cos(a) * (R - 0.015), 0.44, z + sin(a) * (R - 0.015), [[0.034, 0], [0.036, 0.018], [0.001, 0.04]], i % 3 ? 0xe4ddcf : 0xc9c0b0, K.plaster, 6)
    }
    for (let i = 0; i < 16; i++) {
      const a = r() * TAU,
        q = r() * w * 0.42,
        h = 0.3 + r() * 0.45,
        px = x + cos(a) * q,
        pz = z + sin(a) * 0.15,
        lx = (r() - 0.5) * 0.34,
        lz = (r() - 0.5) * 0.34
      const g = C(0x4c6b2c).lerp(C(0x86a24a), r())
      k.quad(
        [px - 0.035, 0.42, pz],
        [px + 0.035, 0.42, pz],
        [px + lx + 0.05, 0.42 + h, pz + lz],
        [px + lx - 0.05, 0.42 + h * 0.86, pz + lz],
        g,
        K.leaf
      )
      if (i % 5 === 0)
        k.box(px + lx, 0.4 + h, pz + lz, 0.07, 0.07, 0.07, r() < 0.5 ? 0xd2486a : 0xf1d35a, K.goods)
    }
  }
  goods(k, kind, x, w, z, wood) {
    const r = this.r
    const back = z + 0.2
    k.box(x, 0.02, z + 0.02, w, 2.1, 0.04, C(0x3a2d22), K.wood)
    for (const y of [0.55, 1.05, 1.55]) k.box(x, y, back, w - 0.12, 0.04, 0.36, wood, K.wood, { skip: 'u' })
    for (const y of [0.05, 0.59, 1.09, 1.59])
      for (let q = -w / 2 + 0.22; q < w / 2 - 0.12; q += 0.24 + r() * 0.12) {
        const h = 0.16 + r() * 0.2,
          e = 0.07 + r() * 0.05
        if (kind === 'cloth')
          k.box(x + q, y, back, 0.2, h, 0.26, C([0x7c2f28, 0x9c7434, 0x2f3f52, 0xb9a888, 0x54302c, 0x3d4a3a][floor(r() * 6)]).multiplyScalar(0.8 + r() * 0.4), K.cloth, {})
        else if (kind === 'jars')
          k.lathe(
            x + q,
            y,
            back,
            [
              [e, 0],
              [e, h * 0.8],
              [e * 0.7, h * 0.86],
              [e * 0.72, h],
            ],
            C(0xc98a24).lerp(C(0x7b3d10), r()),
            K.goods,
            7
          )
        else if (kind === 'pots')
          k.lathe(
            x + q,
            y,
            back,
            [
              [e * 0.6, 0],
              [e * 1.05, h * 0.35],
              [e * 0.5, h * 0.75],
              [e * 0.62, h],
              [0.01, h * 1.15],
            ],
            r() < 0.6 ? C(0xb98a3e) : C(0x8d4a2a),
            r() < 0.5 ? K.iron : K.goods,
            8
          )
        else if (kind === 'herbs')
          k.lathe(
            x + q,
            y,
            back,
            [
              [e, 0],
              [e * 1.2, h * 0.5],
              [e * 1.7, h],
              [0.02, h * 1.25],
            ],
            C(0x3f5530).lerp(C(0x6d7d46), r()),
            K.leaf,
            8
          )
        else
          k.lathe(
            x + q,
            y,
            back,
            [
              [e * 0.8, 0],
              [e * 1.35, h * 0.55],
              [e * 1.1, h * 0.8],
              [e * 0.9, h * 0.8],
            ],
            C(0xa78a62).lerp(C(0x80553a), r()),
            kind === 'baskets' ? K.cloth : K.goods,
            8
          )
      }
    this.lamps.length % 2 && k.box(x, 2.12, z + 0.9, 0.12, 0.06, 0.12, warm, K.glow, {})
    // Open sacks and baskets by the threshold.
    for (const e of [-1, 1])
      if (r() < 0.75) {
        const px = x + e * (w / 2 - 0.28),
          pz = z + 1.2 + r() * 0.35,
          t = kind === 'sacks' ? C(0x9c8a6c) : C(0x94744c)
        k.lathe(
          px,
          0.02,
          pz,
          [
            [0.17, 0],
            [0.24, 0.2],
            [0.22, 0.4],
            [0.2, 0.4],
            [0.18, 0.34],
            [0.01, 0.42],
          ],
          t,
          K.goods,
          16
        )
      }
  }
  edges() {
    const thresholds = this.thresholds ?? []
    const onFloor = (a, x, z, side, reach) => {
      const u = x - a.x, v = z - a.z
      return abs(a.c * u - a.s * v) <= a.hw + side && abs(a.s * u + a.c * v) <= a.hd + reach
    }
    // A saved game may resume inside a shop above a steep cut. In that
    // case the floor can lie above the walker's usual soil-based step limit.
    const minX = min(...thresholds.map((a) => a.x - a.hw - a.hd))
    const maxX = max(...thresholds.map((a) => a.x + a.hw + a.hd))
    const minZ = min(...thresholds.map((a) => a.z - a.hw - a.hd))
    const maxZ = max(...thresholds.map((a) => a.z + a.hw + a.hd))
    this.ground.patches.push((x, z, y, from) => {
      if (from !== Infinity || x < minX || x > maxX || z < minZ || z > maxZ) return y
      for (const a of thresholds) if (onFloor(a, x, z, 0, 0)) return max(y, a.y)
      return y
    })
    // Close the gaps between the shops with low garden walls.
    const clear = (x, z, skip) => {
      if(x<=-11.8 && z>=70 && z<=92)return false
      if (x>6 && x<46 && z>76.6 && z<91) return false
      if (thresholds.some((a) => onFloor(a, x, z, 0.28, 0.62))) return false
      if (skip && plan.squares.some((q) => inPoly(x, z, q.poly))) return false
      for (const l of plan.lanes) {
        if (l === skip) continue
        const [a, b] = l.pts,
          dx = b[0] - a[0],
          dz = b[1] - a[1],
          t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))
        if (hypot(x - a[0] - dx * t, z - a[1] - dz * t) < l.w / 2 + 0.1) return false
      }
      for (const s of plan.stairs) {
        const dx = s.to[0] - s.from[0],
          dz = s.to[1] - s.from[1],
          t = clamp(((x - s.from[0]) * dx + (z - s.from[1]) * dz) / (dx * dx + dz * dz))
        if (hypot(x - s.from[0] - dx * t, z - s.from[1] - dz * t) < s.w / 2 + 0.35) return false
      }
      return true
    }
    const taken = (x, z) =>
      plan.shops.some((b) => {
        const c = cos(b.yaw),
          s = sin(b.yaw),
          dx = x - b.x,
          dz = z - b.z
        return abs(c * dx - s * dz) < b.w / 2 + 0.05 && abs(s * dx + c * dz) < b.d / 2 + 0.3
      })
    const trace = (points, y, skip, into) => {
      let from = null,
        last = null
      for (const p of points) {
        const ok = clear(p[0], p[1], skip) && !taken(p[0], p[1])
        if (ok) {
          from ??= p
          last = p
        }
        if ((!ok || p === points.at(-1)) && from) {
          const L = hypot(last[0] - from[0], last[1] - from[1])
          if (L > 0.5) this.rail(from, last, y)
          // Lamp posts stand in the parapet, off the walkway.
          if (into && L > 1.9)
            for (let i = 0, n = Math.max(1, floor(L / 6)); i < n; i++) {
              const t = (i + 0.5) / n, x = mix(from[0], last[0], t), z = mix(from[1], last[1], t)
              if ((this.posts ??= []).some((p) => hypot(p[0] - x, p[1] - z) < 3.6)) continue
              this.posts.push([x, z])
              this.post(x, z, y, x + into[0], z + into[1])
            }
          from = null
        }
      }
    }
    for (const l of plan.lanes) {
      const [a, b] = l.pts,
        L = hypot(b[0] - a[0], b[1] - a[1]),
        dx = (b[0] - a[0]) / L,
        dz = (b[1] - a[1]) / L
      for (const s of [-1, 1]) {
        const o = l.w / 2 + 0.32,
          pts = []
        for (let t = 0; t <= L; t += 0.25) {
          const x = a[0] + dx * t - dz * s * o,
            z = a[1] + dz * t + dx * s * o
          pts.push([x, z])
        }
        // The gate forecourt and its forks keep their own lamps.
        if (pts.length) trace(pts, l.y, l, l.fork || l === plan.lanes[0] ? null : [dz * s, -dx * s])
      }
    }
    for (const s of plan.squares) {
      if(s.name!=='square')continue
      const pts = []
      for (let i = 0; i <= s.poly.length * 4; i++) {
        const a = s.poly[floor(i / 4) % s.poly.length],
          b = s.poly[(floor(i / 4) + 1) % s.poly.length],
          t = (i % 4) / 4
        pts.push([s.x + (mix(a[0], b[0], t) - s.x) * 0.975, s.z + (mix(a[1], b[1], t) - s.z) * 0.975])
      }
      let from = null,
        last = null
      const flush = () => {
        if (from && hypot(last[0] - from[0], last[1] - from[1]) > 0.35)
          this.slats(from, last, s.y)
        from = null
      }
      pts.forEach((p, i) => {
        const ok = clear(p[0], p[1]) && !taken(p[0], p[1])
        if (ok) {
          from ??= p
          last = p
        } else flush()
        if (from && i % 4 === 0 && last !== from) {
          flush()
          from = last = p
        }
      })
      flush()
    }
  }
  fence([ax, az], [bx, bz], y) {
    const L = hypot(bx - ax, bz - az),
      yaw = atan2(-(bz - az), bx - ax),
      k = this.k.frame((ax + bx) / 2, y, (az + bz) / 2, yaw)
    // Rough sawn posts and ledgers follow the edge only. Corners share a
    // single upright. Two unpaired ends mark the approach from the alley.
    const posts = (this.rimPosts ??= new Map())
    const timbers = [0x50392a, 0x493426, 0x644936, 0x594333, 0x473426]
    const n = Math.ceil(L / 2.65), bay = L / n
    const mark = Math.round(abs(ax * 13 + bz * 7))
    for (let i = 0; i <= n; i++) {
      const x = mix(ax, bx, i / n), z = mix(az, bz, i / n)
      const key = x.toFixed(3) + ',' + z.toFixed(3)
      const old = posts.get(key)
      if (old) {
        old.used++
        continue
      }
      posts.set(key, { x, z, used: i === 0 || i === n ? 1 : 2 })
      const u = bay * i - L / 2, t = mark + i * 3
      const height = 3.05 + (t % 7) * 0.079, side = 0.155 + (t % 3) * 0.013
      k.box(u, -0.03, 0, side, height + 0.03, side, timbers[t % 5], K.wood, { s: t * 0.17 })
      k.box(u, height, 0, side, 0.009, side, 0x926f50, K.wood, { s: t * 0.09 })
      k.box(u, -0.02, 0, 0.32, 0.14, 0.31, 0x837f77, K.plaster)
      this.solids.disc(x, z, 0.12, y - 0.1, y + height)
    }
    // Keep the sightline over the low crosspieces open. There is no roof.
    k.box(0, 0.93, 0.12, L + 0.09, 0.105, 0.082, 0x674831, K.plank, { skip: 'u', s: ax })
    k.box(0, 2.73, -0.14, L + 0.15, 0.175, 0.119, timbers[mark % 5], K.plank, { skip: 'u', s: az })
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * bay - L / 2, t = mark + i * 3
      const rows = (t % 5) + 1
      for (let row = 0; row < rows; row++) {
        const end = row === rows - 1 && t % 2 === 0 ? bay * 0.27 : 0
        k.box(u - end / 2, 0.045 + row * 0.161, 0.118, bay - 0.012 - end, 0.153, 0.056,
          timbers[(row + t + 2) % 5], K.plank, { s: 0.29 * row + ax })
      }
      if (bay > 1.35 && (mark + i) % 4 === 1)
        k.rod([u - bay * 0.48, 0.22, -0.146], [u + bay * 0.48, 2.72, -0.146],
          0.077, 0x725237, K.wood, 4)
    }
    this.solids.wall(ax, az, bx, bz, 0.155, y - 1, y + 1.12)
    this.solids.wall(ax, az, bx, bz, 0.17, y + 2.73, y + 2.905)
  }
  gate() {
    gateApron(this)
    entryPassage(this,signUv)
    entryRow(this,signUv)
    entryStalls(this,signUv)
    basaltGate(this)
    gateStair(this)
  }
  bench(k, x, z, yaw, w = 1.7) {
    // Slatted seat between two folding hexagonal side frames. The back is
    // on the local -z side.
    const c = cos(yaw), s = sin(yaw), at = (u, y, v) => [x + c * u + s * v, y, z - s * u + c * v]
    for (let i = 0; i < 5; i++) {
      const [X, , Z] = at(0, 0, -0.17 + i * 0.095)
      k.box(X, 0.43, Z, w, 0.028, 0.08, slat[i % 3], K.wood, { yaw, skip: 'u', s: i })
    }
    for (let i = 0; i < 4; i++) {
      const [X, , Z] = at(0, 0, -0.25 - i * 0.035)
      k.box(X, 0.52 + i * 0.105, Z, w, 0.082, 0.026, slat[(i + 1) % 3], K.wood, { yaw, skip: 'u', s: i * 2 })
    }
    for (const e of [-1, 1]) {
      const u = e * (w / 2 - 0.1)
      for (const [a, b] of [[[0.24, 0.42], [0.31, 0.22]], [[0.31, 0.22], [0.2, 0]], [[-0.2, 0.42], [-0.3, 0.22]], [[-0.3, 0.22], [-0.2, 0]],
        [[0.2, 0.02], [-0.2, 0.02]], [[-0.27, 0.41], [0.25, 0.41]], [[-0.21, 0.3], [-0.39, 0.95]]])
        k.rod(at(u, a[1], a[0]), at(u, b[1], b[0]), 0.026, slat[1], K.wood, 4)
    }
    const p = V(x, 0, z).applyMatrix4(k.at)
    this.solids.box(p.x, p.z, w / 2, 0.24, k.yaw + yaw, p.y - 0.5, p.y + 0.47)
  }
  table(k, x, z, seats = 3) {
    const r = this.r
    k.lathe(
      x,
      0,
      z,
      [
        [0.24, 0],
        [0.05, 0.05],
        [0.045, 0.68],
      ],
      iron,
      K.iron,
      8
    )
    k.lathe(
      x,
      0.68,
      z,
      [
        [0.38, 0],
        [0.4, 0.02],
        [0.39, 0.05],
        [0.001, 0.05],
      ],
      woods[2],
      K.wood,
      14
    )
    k.lathe(
      x + 0.1,
      0.73,
      z,
      [
        [0.03, 0],
        [0.055, 0.05],
        [0.035, 0.1],
        [0.045, 0.14],
        [0.005, 0.18],
      ],
      C(0xc49a44),
      K.iron,
      8
    )
    for (let i = 0; i < 3; i++)
      k.lathe(
        x - 0.12 + i * 0.09,
        0.73,
        z + 0.14,
        [
          [0.018, 0],
          [0.03, 0.045],
        ],
        C(0xf4efe4),
        K.goods,
        6
      )
    const o = r() * TAU
    for (let i = 0; i < seats; i++) {
      const a = o + (i / seats) * TAU,
        sx = x + cos(a) * 0.78,
        sz = z + sin(a) * 0.78
      k.lathe(
        sx,
        0,
        sz,
        [
          [0.17, 0],
          [0.13, 0.2],
          [0.17, 0.4],
          [0.18, 0.46],
          [0.001, 0.47],
        ],
        C(0xa77a43),
        K.cloth,
        9
      )
    }
    const p = V(x, 0, z).applyMatrix4(k.at)
    this.solids.disc(p.x, p.z, 0.42, p.y - 0.4, p.y + 0.75)
  }
  square() {
    courtyard(this,signUv)
    taifHouse(this)
    landing(this)
    const k=this.k, cream=C(0xe9dac0), steel=C(0x404344)
    const b=plan.shops.find(b=>b.lane===4)
    if (b) {
      const terra=C(0xc27756), lip=C(0xede3d5)
      k.frame(b.x+.95,A,b.z,b.yaw)
      k.box(0,3.56,0,6.4,.54,4.7,stone[1],K.plaster)
      for(let i=0;i<2;i++) {
        const y=4.1+i*3.05
        k.box(0,y-.1,0,6.32,3.12,4.64,terra,K.plaster,{s:i*3.7})
        k.box(0,y-.12,0,6.62,.16,4.92,lip,K.plaster)
        for (const x of [-2.05,0,2.05]) {
          k.box(x,y+.66,2.34,1.29,1.69,.11,cream,K.plaster)
          k.box(x,y+.78,2.405,1.06,1.45,.064,C(0x29383b),K.iron)
          k.box(x,y+.68,2.47,1.36,.09,.28,lip,K.plaster)
          k.box(x,y+.78,2.46,.049,1.42,.05,lip,K.iron)
          k.box(x,y+1.77,2.46,1.06,.044,.05,lip,K.iron)
          if(x>0 && !i) {
            k.box(x,y+.18,2.52,.85,.44,.43,cream,K.plaster)
            for(let j=0;j<6;j++) k.box(x,y+.24+.05*j,2.74,.69,.024,.02,steel,K.iron)
          }
          // Painted grilles over the lower windows.
          if(!i) for(let j=0;j<7;j++) k.box(x-.48+j*.16,y+.78,2.5,.018,1.45,.018,lip,K.iron)
          // Plainer openings towards the valley.
          if(x) this.casement(k,x*.8,y+.86,-2.32,PI,1.02,1.32,lip)
        }
        for (const e of [-1,1]) for(const q of [-1.05,1.05]) this.casement(k,e*3.16,y+.86,q,e*PI/2,.92,1.32,lip)
      }
      k.box(0,10.17,0,6.54,.19,4.94,lip,K.plaster)
      k.box(0,10.36,2.3,6.32,.59,.15,terra,K.plaster)
      k.lathe(2.18,10.36,-.67,[[.7,0],[.76,.13],[.76,1.16],[.42,1.35],[.001,1.35]],cream,K.plaster,18)
      k.frame(0,A,0)
    }
    // Slat benches face the fig from the valley side of the square.
    k.frame(0,A,0)
    this.bench(k,3.24,77.36,-.764,1.6)
    this.bench(k,-4.53,77.35,.52,1.6)
    this.pergola(plan.lanes[9])
  }
  casement(k,x,y,z,yaw,w,h,lip) {
    const c=cos(yaw), s=sin(yaw)
    const part=(u,v,out,a,b,d,paint,kind)=>k.box(x+c*u+s*out,y+v,z-s*u+c*out,a,b,d,paint,kind,{yaw})
    part(0,-.07,.02,w+.22,h+.16,.07,lip,K.plaster)
    part(0,0,.035,w,h,.06,C(0x26353a),K.iron)
    part(0,0,.07,.05,h,.03,lip,K.iron)
    part(0,h*.62,.07,w,.045,.03,lip,K.iron)
    part(0,-.1,.1,w+.3,.07,.22,lip,K.plaster)
  }
  // Log pergola with cloth strips over the walk to the lookout. Its posts
  // share the line of the parapets.
  pergola(l) {
    const [a,b]=l.pts, L=hypot(b[0]-a[0],b[1]-a[1]), o=l.w/2+.34, end=4.75
    const k=this.k.frame(a[0],l.y,a[1],atan2(b[0]-a[0],b[1]-a[1]))
    for(const t of [.35,2.5,end]) {
      for(const e of [-1,1]) {
        k.tube([[e*o,-.9,t,.12],[e*o,1.4,t,.112],[e*o,2.96,t,.1]],logs[1],K.bark,9)
        k.rod([e*o,2.3,t],[e*(o-.62),2.93,t],.055,logs[2],K.bark,7)
        const p=V(e*o,0,t).applyMatrix4(k.at)
        this.solids.disc(p.x,p.z,.13,l.y-1,l.y+3)
      }
      k.rod([-o-.4,3.03,t],[o+.4,3.03,t],.095,logs[0],K.bark,9)
    }
    for(const e of [-1,0,1]) k.rod([e*o,3.19,-.15],[e*o,3.19,end+.45],.075,logs[2],K.bark,8)
    for(let i=0;i<=11;i++) k.rod([-o-.35,3.3,.02+i*.44],[o+.35,3.3,.05+i*.44],.036,logs[i%3],K.bark,6)
    // Loose cotton strips woven over every second batten.
    for(let i=0;i<5;i++) {
      const x0=-o+.18+i*.64, x1=x0+.4
      for(let j=0;j<11;j++) {
        const y0=j%2?3.255:3.35, y1=j%2?3.35:3.255
        k.quad([x0,y0,.03+j*.44],[x1,y0,.03+j*.44],[x1,y1,.47+j*.44],[x0,y1,.47+j*.44],i%2?0xe6d9bd:0xcdb58c,K.cloth)
      }
    }
    this.bell(k,0,3,.35+1.07,.26)
    this.bell(k,0,3,2.5+1.12,.26)
  }
  cart(x, y, z, yaw) {
    const k = this.k.frame(x, y, z, yaw),
      r = this.r
    k.box(0, 0.62, 0, 1.6, 0.08, 0.85, woods[0], K.wood, { skip: 'u' })
    for (const e of [-1, 1]) k.box(0, 0.7, e * 0.41, 1.6, 0.18, 0.04, woods[2], K.wood)
    for (const e of [-1, 1])
      k.tube(
        Array.from({ length: 17 }, (_, i) => [
          cos((i / 16) * TAU) * 0.36 - 0.35,
          0.36 + sin((i / 16) * TAU) * 0.36,
          e * 0.5,
          0.03,
        ]),
        woods[1],
        K.wood,
        5
      )
    for (const e of [-1, 1]) {
      k.rod([0.62, 0, e * 0.32], [0.62, 0.62, e * 0.32], 0.035, woods[1], K.wood)
      k.rod([0.74, 0.68, e * 0.36], [1.35, 0.86, e * 0.34], 0.03, woods[1], K.wood)
      k.rod([-0.75, 0.7, e * 0.4], [-0.75, 2, e * 0.4], 0.028, woods[1], K.wood)
      k.rod([0.75, 0.7, e * 0.4], [0.75, 2, e * 0.4], 0.028, woods[1], K.wood)
    }
    k.quad([-0.95, 1.92, 0.62], [0.95, 1.92, 0.62], [0.95, 2.2, 0], [-0.95, 2.2, 0], 0xb5482f, K.cloth)
    k.quad([0.95, 1.92, -0.62], [-0.95, 1.92, -0.62], [-0.95, 2.2, 0], [0.95, 2.2, 0], 0xb5482f, K.cloth)
    for (let i = 0; i < 22; i++) {
      const c = [0xd9642a, 0xc92f2b, 0xe3b233, 0x5e7f2c][floor(r() * 4)],
        s = 0.07 + r() * 0.03
      k.lathe(
        -0.68 + (i % 8) * 0.19,
        0.72,
        -0.24 + floor(i / 8) * 0.23,
        [
          [0.01, 0],
          [s, s * 0.7],
          [s * 0.8, s * 1.5],
          [0.005, s * 1.9],
        ],
        c,
        K.goods,
        7
      )
    }
    this.solids.box(x, z, 0.85, 0.5, yaw, y - 0.5, y + 2)
  }
  lookout() {
    unfinished(this, plan.squares[1])
  }
  stringLights() {
    const k = this.k.frame()
    const line = (a, b, sag, n) => {
      const pts = []
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          y = mix(a[1], b[1], t) - 4 * sag * t * (1 - t)
        pts.push([mix(a[0], b[0], t), y, mix(a[2], b[2], t), 0.008])
        if (i && i < n)
          k.lathe(
            pts.at(-1)[0],
            y - 0.1,
            pts.at(-1)[2],
            [
              [0.006, 0],
              [0.034, 0.035],
              [0.02, 0.075],
              [0.01, 0.09],
            ],
            warm,
            K.glow,
            6
          )
      }
      k.tube(pts, iron, K.iron, 3)
    }
    // Anchor every span to actual masonry instead of estimating rooflines.
    for (const [i,l] of plan.lanes.entries()) {
      if(i===0 || i===1)continue
      const fronts=this.hooks.filter(h=>h.b.lane===i)
      if (!fronts.some(h=>h.b.side===-1) || !fronts.some(h=>h.b.side===1)) continue
      for(const {p} of fronts) k.rod([p[0],p[1]-.52,p[2]],[p[0],p[1]+.08,p[2]],.027,iron,K.iron)
      for(const h of fronts.filter(h=>h.b.side===-1)){
        const opposite=fronts.filter(q=>q.b.side===1)
        const len=({p})=>hypot(p[0]-h.p[0],p[2]-h.p[2])
        const target=opposite.sort((a,b)=>len(a)-len(b))[0]
        if(len(target)<8) line(h.p,target.p,.35,Math.round(len(target)*2.1))
      }
    }
    line([-8.3,A+3.46,77.5],[-9.48,A+3.09,81.83],.29,9)
  }
  fig() {
    this.crown = plantFig(this.group, this.courtLeaves)
    this.solids.disc(tree.x, tree.z, 1.45, tree.y - 1, tree.y + 5)
  }
  update(eye) {
    const d = hypot(eye.x + 2, eye.z - 81)
    this.group.visible = d < 1500
  }
}
