import { min, max, clamp, hypot, cos, sin, abs, smooth, mix, TAU } from '../core.mjs'
import { toLocal, landmarks, trust, toGeo } from './geo.mjs'
import { HX, HZ } from './ground.mjs'
import { parks, parkFor } from './parks.mjs'
import { path as walk, extent } from './trail.mjs'
import { plan, gateSteps, taif, taifSeats, fourSteps, sideRamp, seatSteps, tree, stairSteps, A, terrace, flight as access } from './bazaarPlan.mjs'
import { Sheet, halo, roadNames, mark, furniture } from './cartography.mjs'
// The interactive map and the corner map. Both are drawn from the game's own
// terrain and road graph, so what is shown is what can be driven.
// Colour, real width in metres and least width in pixels of each road class.
const roadStyle = [
  ['#f9c04a', 7.2, 4.4],
  ['#ffdc82', 6.2, 3.5],
  ['#fffaf0', 5.2, 2.5],
  ['#ffffff', 5, 2.3],
  ['#f6f1e4', 4.4, 2],
  ['#efe8d8', 4.2, 1.7],
  ['#a87a45', 3.4, 1.5],
]
const TRACK = 6

// Cache the market in metres, so the rotating mini map and the detailed
// pedestrian map use exactly the same thresholds, alleys and flights.
function marketPlan() {
  const roofs = [new Path2D(), new Path2D(), new Path2D()]
  const thresholds = new Path2D(), paving = new Path2D(), works = new Path2D()
  const flights = new Path2D(), treads = new Path2D(), sparse = new Path2D()
  const points = []
  function polygon(path, ring) {
    points.push(...ring)
    path.moveTo(...ring[0])
    for (let i = 1; i < ring.length; i++) path.lineTo(...ring[i])
    path.closePath()
  }
  for (const s of plan.squares) polygon(s.name === 'lookout' ? works : paving, s.poly)
  for (const [i, shop] of plan.shops.entries()) {
    polygon(roofs[i % 3], plan.corners(shop))
    const c = cos(shop.yaw), s = sin(shop.yaw)
    const x = shop.x + s * shop.d / 2, z = shop.z + c * shop.d / 2
    const r = shop.w * .32
    thresholds.moveTo(x - c * r, z + s * r)
    thresholds.lineTo(x + c * r, z - s * r)
  }
  for (const lane of plan.lanes) {
    for (let i = 1; i < lane.pts.length; i++) {
      const a = lane.pts[i - 1], b = lane.pts[i]
      const dx = b[0] - a[0], dz = b[1] - a[1]
      const t = lane.w / (2 * hypot(dx, dz))
      polygon(paving, [
        [a[0] + dz * t, a[1] - dx * t], [b[0] + dz * t, b[1] - dx * t],
        [b[0] - dz * t, b[1] + dx * t], [a[0] - dz * t, a[1] + dx * t],
      ])
      for (const p of [a, b]) {
        paving.moveTo(p[0] + lane.w / 2, p[1])
        paving.arc(...p, lane.w / 2, 0, TAU)
      }
    }
  }
  for(const {x0,x1,z0,z1} of [sideRamp,...seatSteps])paving.rect(x0,z0,x1-x0,z1-z0)
  const oldHouse=new Path2D()
  polygon(oldHouse,plan.corners(taif))
  const deck = new Path2D()
  polygon(deck,terrace)
  const upstairs={lo:A,hi:tree.y,w:access.w,from:[access.x,access.z],to:[access.x,access.z+access.run]}
  for (const flight of [...plan.stairs,gateSteps,upstairs]) {
    const { from, to, w } = flight, { n } = flight===upstairs ? access : stairSteps(flight)
    const dx = to[0] - from[0], dz = to[1] - from[1]
    const span = w / (2 * hypot(dx, dz))
    const across = (t, sign) => [from[0] + dx * t + dz * span * sign, from[1] + dz * t - dx * span * sign]
    polygon(flights, [across(0, 1), across(1, 1), across(1, -1), across(0, -1)])
    for (const [path, count] of [[treads, n], [sparse, min(4, n)]])
      for (let j = 1; j < count; j++) {
        path.moveTo(...across(j / count, .9))
        path.lineTo(...across(j / count, -.9))
      }
  }
  const xs = points.map(([x]) => x), zs = points.map(([, z]) => z)
  const w = max(...xs) - min(...xs), h = max(...zs) - min(...zs)
  const x = min(...xs) + w / 2, z = min(...zs) + h / 2
  const lookout = plan.squares.find((p) => p.name === 'lookout')
  const hatch = new Path2D()
  for (let i = -w - h; i < w + h; i += 2.2) {
    hatch.moveTo(x + i - h, z + h)
    hatch.lineTo(x + i + h, z - h)
  }
  const crown = new Path2D()
  for (let i = 0; i < 9; i++) {
    const a = TAU * i / 9, r = 1.81 + .17 * sin(4 * a)
    const cx = tree.x + r * cos(a), cz = tree.z + r * sin(a) * .9
    crown.moveTo(cx + 2.13, cz)
    crown.arc(cx, cz, 2.13, 0, TAU)
  }
  crown.moveTo(tree.x + 2.4, tree.z)
  crown.arc(tree.x, tree.z, 2.4, 0, TAU)
  return { x, z, w, h, roofs, oldHouse, thresholds, paving, deck, works, flights, treads, sparse, hatch, lookout, crown }
}

function drawMarket(g, p, k) {
  g.save()
  const ink = (path, color, width) => {
    g.lineWidth = width
    g.strokeStyle = color
    g.stroke(path)
  }
  const wash = (path, color) => {
    g.fillStyle = color
    g.fill(path)
  }
  const edge = min(.54, 1.16 / k)
  ink(p.paving, '#70553c', edge * 1.8)
  wash(p.paving, '#ffefc5')
  wash(p.works, '#f6c67f')
  if (k > .95) {
    g.save()
    g.clip(p.works)
    ink(p.hatch, '#bd692e', .74)
    g.restore()
    g.setLineDash([1.2, .74])
    ink(p.works, '#78411f', edge * 1.55)
    g.setLineDash([])
  }
  const terra = ['#db9161', '#ce7445', '#e2a670']
  for (const [i, path] of p.roofs.entries()) {
    wash(path, terra[i])
    ink(path, '#623622', edge)
  }
  if (k > 1.3) ink(p.thresholds, '#ffe1a2', .47)
  wash(p.oldHouse,'#966c4b')
  ink(p.oldHouse,'#543724',edge*1.4)
  if(k>3.5){
    g.fillStyle='#634430'
    for(const chair of taifSeats)g.fillRect(chair.x-chair.width/2,chair.z-.24,chair.width,.48)
  }
  wash(p.deck, '#b98456')
  ink(p.deck, '#50361c', edge)
  wash(p.flights, '#f5d68d')
  ink(p.flights, '#6d502c', edge)
  if (k > 1.1) ink(k > 5 ? p.treads : p.sparse, '#82582b', min(.33, .78 / k))
  ink(p.crown, '#183f2e', edge * 2)
  wash(p.crown, '#357746')
  if (k > 1) {
    g.translate(tree.x, tree.z)
    for (let i = 0; i < 7; i++) {
      const a = TAU * i / 7
      g.beginPath()
      g.arc(2.1 * cos(a) - .42, 1.92 * sin(a) - .47, 1.55, 0, TAU)
      g.fillStyle = i < 3 ? '#53944f' : '#75a957'
      g.fill()
    }
    g.beginPath()
    g.arc(-.51, -.57, 1.76, 0, TAU)
    g.fillStyle = '#94be61'
    g.fill()
  }
  g.restore()
}

export class Chart {
  constructor(ground, market) {
    this.ground = ground
    this.market = market
    this.bazaar = marketPlan()
    this.walk = new Path2D()
    walk.forEach(({x,z},i)=> i ? this.walk.lineTo(x,z) : this.walk.moveTo(x,z))
    this.places = landmarks.map((l) => ({ ...l, ...toLocal(l.lat, l.lon) }))
    this.relief()
    this.view = { x: 0, z: 0, k: 0.12 }
    this.pointers = new Map()
  }
  relief() {
    const gr = this.ground
    this.sheet = new Sheet(gr)
    const net = gr.net
    this.paths = roadStyle.map(() => new Path2D())
    for (const e of net.edges) {
      const p = this.paths[e.cls]
      p.moveTo(net.x[e.from], net.z[e.from])
      for (let i = e.from + 1; i <= e.to; i++) p.lineTo(net.x[i], net.z[i])
    }
    this.houses = new Path2D()
    this.mapped = new Path2D()
    this.parks = new Path2D()
    this.sites = new Path2D()
    for (const q of parks) {
      this.parks.moveTo(...q.outline[0])
      q.outline.slice(1).forEach(point=>this.parks.lineTo(...point))
      this.parks.closePath()
    }
    for (const q of gr.homes) {
      const c = cos(q.yaw), s = sin(q.yaw)
      const ring = q.outline ?? [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b]) => [
        q.x + (c*a*q.w+s*b*q.d)*.5, q.z + (c*b*q.d-s*a*q.w)*.5
      ])
      // Footprints from OpenStreetMap or the building atlas, rough park
      // facilities, and houses placed by estimate each get their own ink.
      const path=gr.atlas && parkFor(q) ? this.sites : q.outline || q.mapped ? this.mapped : this.houses
      path.moveTo(...ring[0])
      for(let i=1;i<ring.length;i++) path.lineTo(...ring[i])
      path.closePath()
    }
  }
  // Draw the ground, roads and route into any context. `rot` turns the map.
  paint(g, w, h, view, route, dpr, full = false) {
    const { x, z, k, rot = 0 } = view
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.fillStyle = '#8d9b78'
    g.fillRect(0, 0, w, h)
    g.translate(w / 2, h / 2)
    g.rotate(-rot)
    g.scale(k, k)
    g.translate(-x, -z)
    g.lineCap = g.lineJoin = 'round'
    if (full) this.sheet.draw(g, view, w, h)
    else {
      g.imageSmoothingEnabled = true
      g.drawImage(this.sheet.canvas, -HX, -HZ, 2 * HX, 2 * HZ)
    }
    g.fillStyle = 'rgba(104,176,104,.55)'
    g.fill(this.parks)
    g.strokeStyle = '#3f7f43'
    g.lineWidth = 1.3/k
    g.stroke(this.parks)
    if (k > 0.22) {
      if (full && k > .34) {
        // A short shadow lifts the buildings off the relief.
        g.save()
        g.translate(1.5, 1.7)
        g.fillStyle = 'rgba(52,38,24,.36)'
        g.fill(this.houses)
        g.fill(this.mapped)
        g.restore()
      }
      for (const [path, fill, line] of [
        [this.houses, '#f4ead7', 'rgba(116,92,66,.72)'],
        [this.mapped, '#dd9c74', '#7a4027'],
        [this.sites, '#dcebc0', '#54783f'],
      ]) {
        g.fillStyle = fill
        g.fill(path)
        if (!full || k < .34) continue
        g.strokeStyle = line
        g.lineWidth = min(.6, .9/k)
        g.stroke(path)
      }
      const p = this.bazaar
      if (hypot(x - p.x, z - p.z) <= .5 * (hypot(p.w, p.h) + hypot(w, h) / k))
        drawMarket(g, p, k)
    }
    if(k>.21){
      g.strokeStyle='#fff1c9'
      g.lineWidth=max(2.4,5/k)
      g.stroke(this.walk)
      g.lineWidth=max(1.55,2.7/k)
      g.strokeStyle='#077347'
      g.stroke(this.walk)
    }
    // All edges first and then all surfaces, so junctions stay open.
    const small = k < 0.16 ? 5 : 6,
      slim = k < .2 ? .72 : 1
    const width = (i) => max(roadStyle[i][1], (roadStyle[i][2] * slim) / k)
    g.strokeStyle = '#5b4127'
    for (let i = min(small, TRACK - 1); i >= 0; i--) {
      g.lineWidth = width(i) + (k < .2 ? 1.3 : 2) / k
      g.stroke(this.paths[i])
    }
    for (let i = small; i >= 0; i--) {
      g.strokeStyle = roadStyle[i][0]
      g.lineWidth = i === TRACK && k > 1 ? 2.2 : width(i)
      if (i === TRACK) g.setLineDash([max(5, 6 / k), max(3.6, 4 / k)])
      g.stroke(this.paths[i])
      g.setLineDash([])
    }
    if (full && k > 1.5) {
      g.strokeStyle = 'rgba(122,84,30,.62)'
      g.lineWidth = .22
      g.setLineDash([3, 4])
      g.stroke(this.paths[0])
      g.stroke(this.paths[1])
      g.setLineDash([])
    }
    if (route) {
      g.beginPath()
      route.points.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)))
      g.strokeStyle = '#fffdf4'
      g.lineWidth = 9.5 / k
      g.stroke()
      g.strokeStyle = '#0b63c4'
      g.lineWidth = 6 / k
      g.stroke()
      if (full) this.chevrons(g, route.points, k)
    }
  }
  // White arrowheads show the way along the route.
  chevrons(g, points, k) {
    let left = 40 / k
    g.beginPath()
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], dx = b.x - a.x, dz = b.z - a.z, L = hypot(dx, dz)
      while (left < L) {
        const u = dx / L, v = dz / L, px = a.x + u * left, pz = a.z + v * left, s = 2.6 / k
        g.moveTo(px - (u + v) * s, pz - (v - u) * s)
        g.lineTo(px, pz)
        g.lineTo(px - (u - v) * s, pz - (v + u) * s)
        left += 62 / k
      }
      left -= L
    }
    g.strokeStyle = '#fff'
    g.lineWidth = 1.7 / k
    g.stroke()
  }
  arrow(g, x, y, yaw, size, color = '#ff5a1f') {
    g.save()
    g.translate(x, y)
    g.rotate(yaw)
    g.beginPath()
    g.moveTo(0, -size)
    g.lineTo(size * 0.72, size * 0.8)
    g.lineTo(0, size * 0.42)
    g.lineTo(-size * 0.72, size * 0.8)
    g.closePath()
    g.fillStyle = color
    g.strokeStyle = '#fff'
    g.lineWidth = 2
    g.fill()
    g.stroke()
    g.restore()
  }
  corner(canvas, pos, yaw, route, car) {
    const dpr = min(2, devicePixelRatio || 1),
      s = canvas.clientWidth
    if (!s) return
    if (canvas.width !== round(s * dpr)) canvas.width = canvas.height = round(s * dpr)
    // On foot the parked car is supplied. Ease into the alleys as the
    // player approaches, keeping the player arrow at a steady screen offset.
    const g = canvas.getContext('2d'),
      detail = car ? 1 - smooth(4, 65, min(this.marketDistance(pos),max(0,hypot(pos.x-extent.x,pos.z-extent.z)-51))) : 0,
      k = mix(.36, s / 58, detail),
      ahead = mix(.36 * 62, s * .115, detail) / k,
      v = { x: pos.x + sin(yaw) * ahead, z: pos.z - cos(yaw) * ahead, k, rot: yaw }
    this.paint(g, s, s, v, route, dpr)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const at = (x, z) => {
      const dx = (x - v.x) * k,
        dz = (z - v.z) * k
      return [s / 2 + dx * cos(yaw) + dz * sin(yaw), s / 2 - dx * sin(yaw) + dz * cos(yaw)]
    }
    for (const p of this.places) {
      const [a, b] = at(p.x, p.z)
      if (a < 0 || b < 0 || a > s || b > s) continue
      g.beginPath()
      g.arc(a, b, k > 1 ? 3 : 4.5, 0, 7)
      g.fillStyle = '#ffffff'
      g.strokeStyle = '#7a3a14'
      g.lineWidth = 2.5
      g.fill()
      g.stroke()
    }
    if (car) {
      const [a, b] = at(car.x, car.z)
      g.fillStyle = '#ffb703'
      g.strokeStyle = '#222'
      g.lineWidth = 1.5
      g.beginPath()
      g.arc(clamp(a, 6, s - 6), clamp(b, 6, s - 6), 5, 0, 7)
      g.fill()
      g.stroke()
    }
    this.arrow(g, ...at(pos.x, pos.z), 0, 9)
  }
  marketDistance(pos) {
    const b = this.bazaar
    return hypot(max(0, abs(pos.x - b.x) - b.w / 2), max(0, abs(pos.z - b.z) - b.h / 2))
  }
  frameMarket() {
    const p = this.bazaar, w = this.canvas.clientWidth, h = this.canvas.clientHeight
    // Reserve space above the first row and below the lookout for callouts.
    const k = clamp(min((w - 72) / p.w, (h - 138) / p.h), .5, 6.3)
    this.view = { x: p.x, z: p.z, k }
  }
  frameCoffee(){
    const {x,z,w,h}=extent
    this.view={x,z,k:clamp(min((this.canvas.clientWidth-110)/w,(this.canvas.clientHeight-105)/h),.6,6.3)}
  }
  // Full map interactions.
  open(canvas, state, pick, signal) {
    this.canvas = canvas
    this.state = state
    this.pick = pick
    this.selected = state.to ?? null
    this.view = { x: state.pos.x, z: state.pos.z, k: 0.2 }
    if (state.car && this.marketDistance(state.pos) < 4) this.frameMarket()
    this.pointers.clear()
    const on = (n, f, o) => canvas.addEventListener(n, f, { signal, ...o })
    on('pointerdown', (e) => {
      canvas.setPointerCapture?.(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY, moved: 0 })
    })
    on('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId)
      if (!p) return
      const dx = e.offsetX - p.x,
        dy = e.offsetY - p.y,
        two = [...this.pointers.values()].filter((q) => q !== p)[0]
      if (two) {
        const a = hypot(p.x - two.x, p.y - two.y),
          b = hypot(e.offsetX - two.x, e.offsetY - two.y)
        this.zoom(b / max(20, a), (e.offsetX + two.x) / 2, (e.offsetY + two.y) / 2)
        two.moved = 99
      }
      this.view.x -= dx / this.view.k / (two ? 2 : 1)
      this.view.z -= dy / this.view.k / (two ? 2 : 1)
      p.x = e.offsetX
      p.y = e.offsetY
      p.moved += abs(dx) + abs(dy)
      this.draw()
    })
    const end = (e) => {
      const p = this.pointers.get(e.pointerId)
      this.pointers.delete(e.pointerId)
      if (p && p.moved < 9 && e.type === 'pointerup') this.tap(p.x, p.y)
    }
    on('pointerup', end)
    on('pointercancel', end)
    on(
      'wheel',
      (e) => {
        e.preventDefault()
        this.zoom(Math.exp(-clamp(e.deltaY, -200, 200) * 0.0022), e.offsetX, e.offsetY)
        this.draw()
      },
      { passive: false }
    )
    on('keydown', (e) => {
      const step = 60 / this.view.k,
        move = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        }[e.key]
      if (move) {
        this.view.x += move[0] * step
        this.view.z += move[1] * step
      } else if (e.key === '+' || e.key === '=') this.zoom(1.3)
      else if (e.key === '-') this.zoom(1 / 1.3)
      else return
      e.preventDefault()
      e.stopPropagation()
      this.draw()
    })
    this.draw()
  }
  zoom(f, px = this.canvas.clientWidth / 2, py = this.canvas.clientHeight / 2) {
    const v = this.view,
      k = clamp(v.k * f, 0.07, 9),
      ox = px - this.canvas.clientWidth / 2,
      oy = py - this.canvas.clientHeight / 2
    v.x += ox / v.k - ox / k
    v.z += oy / v.k - oy / k
    v.k = k
  }
  centre(x, z, k = this.view.k) {
    Object.assign(this.view, { x, z, k })
    if (this.selected?.id === 'market' && x === this.selected.x && z === this.selected.z)
      this.frameMarket()
    if(this.selected?.id==='coffee' && x===this.selected.x && z===this.selected.z)this.frameCoffee()
    this.draw()
  }
  screen(x, z) {
    const v = this.view
    return [(x - v.x) * v.k + this.canvas.clientWidth / 2, (z - v.z) * v.k + this.canvas.clientHeight / 2]
  }
  tap(px, py) {
    let best = 30,
      hit = null
    for (const p of this.places) {
      const [x, y] = this.screen(p.x, p.z),
        d = hypot(x - px, y - py)
      if (d < best) {
        best = d
        hit = p
      }
    }
    if (!hit) {
      const v = this.view,
        x = (px - this.canvas.clientWidth / 2) / v.k + v.x,
        z = (py - this.canvas.clientHeight / 2) / v.k + v.z
      if (abs(x) > 2300 || abs(z) > 2400) return
      hit = {
        id: 'point',
        x,
        z,
        ar: 'نقطة على الخريطة',
        en: 'Map point',
        point: true,
        ...toGeo(x, z),
      }
    }
    this.selected = hit
    if (hit.id === 'market' && this.view.k < 1.8) this.frameMarket()
    if (hit.id === 'coffee' && this.view.k < 1.8) this.frameCoffee()
    this.draw()
    this.pick(hit)
  }
  marketLabels(g, ar, taken, w, h) {
    const k = this.view.k, map = this.bazaar
    if (k < 1.8 || this.marketDistance(this.view) * k > hypot(w, h) / 2) return
    g.save()
    g.direction = ar ? 'rtl' : 'ltr'
    g.font = '700 ' + (w < 510 ? '12px ' : '13px ') + (ar ? 'Cairo' : 'Outfit') + ', sans-serif'
    // Keep walking paths readable. Text sits outside the shop rows, with
    // a leader to its map symbol, never over the player's arrow or controls.
    for (const p of [this.state.pos, this.state.car, this.selected]) {
      if (!p) continue
      const [x, y] = this.screen(p.x, p.z)
      taken.push({ x, y, w: 30 })
    }
    const [, top] = this.screen(map.x, map.z - map.h / 2)
    const [, bottom] = this.screen(map.x, map.z + map.h / 2)
    const label = (place, text, below, color, offset = 0) => {
      const [x, y] = this.screen(place.x, place.z)
      if (x < 0 || x > w || y < 0 || y > h) return
      const width = g.measureText(text).width + 18
      const a = clamp(x + offset, width / 2 + 8, w - width / 2 - 8)
      const base = below ? bottom + 26 : top - 26
      for (const row of [0, 1, 2]) {
        const b = base + (below ? 1 : -1) * row * 29
        if (b < 16 || b > h - 18 || (b > h - 52 && a - width / 2 < 135)) continue
        if (b < 228 && a - width / 2 < 120 && a + width / 2 > 58) continue
        if (taken.some((t) => abs(t.x - a) < (t.w + width) / 2 + 6 && abs(t.y - b) < 27)) continue
        taken.push({ x: a, y: b, w: width })
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(a, b)
        g.lineWidth = 2.7
        g.strokeStyle = '#fff3dd'
        g.stroke()
        g.lineWidth = 1.25
        g.strokeStyle = color
        g.stroke()
        g.beginPath()
        g.arc(x, y, 2.9, 0, TAU)
        g.fillStyle = color
        g.fill()
        g.strokeStyle = '#fff3dd'
        g.stroke()
        g.beginPath()
        g.roundRect(a - width / 2, b - 11, width, 22, 6)
        g.fill()
        g.stroke()
        g.fillStyle = '#fffaf0'
        g.fillText(text, a, b + 1)
        break
      }
    }
    label(tree, ar ? 'شجرة التالقة' : 'Taliqa fig', true, '#174932')
    if (map.lookout)
      label(map.lookout, ar ? 'مطل قيد التجهيز' : 'Unfinished lookout', true, '#753b1b')
    const shops = plan.shops.reduce((a, b) => b.z < a.z ? b : a)
    label(shops, ar ? 'الدكاكين' : 'Shops', false, '#733e2b')
    label(taif, ar ? 'بيت الطايف' : 'Taif House',true,'#66432c')
    const flight = fourSteps
    const x = (flight.from[0] + flight.to[0]) / 2, z = (flight.from[1] + flight.to[1]) / 2
    label({ x, z }, ar ? '٤ درجات' : '4 steps', false, '#534129', 5 * k)
    g.restore()
  }
  draw() {
    const c = this.canvas,
      dpr = min(2, devicePixelRatio || 1),
      w = c.clientWidth,
      h = c.clientHeight
    if (!w) return
    const W = round(w * dpr),
      H = round(h * dpr)
    if (c.width !== W || c.height !== H) {
      c.width = W
      c.height = H
    }
    const v = this.view,
      g = c.getContext('2d')
    // Fill the window with mapped ground wherever the scale allows it.
    v.k = max(v.k, max(w / (2 * HX), h / (2 * HZ)) * 0.8)
    const mx = max(0, HX - w / 2 / v.k),
      mz = max(0, HZ - h / 2 / v.k)
    v.x = clamp(v.x, -mx, mx)
    v.z = clamp(v.z, -mz, mz)
    const s = this.state
    this.paint(g, w, h, v, s.route?.(), dpr, true)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const ar = s.lang === 'ar'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const taken = []
    const sorted = [...this.places].sort(
      (a, b) => (b.id === this.selected?.id) - (a.id === this.selected?.id)
    )
    // Signs first, so no name is written underneath one.
    const shown = []
    for (const p of [...sorted].reverse()) {
      const [x, y] = this.screen(p.x, p.z),
        on = this.selected?.id === p.id
      if (x < -10 || y < -10 || x > w + 10 || y > h + 40) continue
      const tall = mark(g, p, x, y, on)
      shown.unshift({ p, x, y, on, tall })
      taken.push(tall > 14 ? { x, y: y - 20, w: 26 } : { x, y, w: 10 })
    }
    if (v.k < 1.8)
      for (const p of [s.pos, s.car]) if (p) {
        const [x, y] = this.screen(p.x, p.z)
        taken.push({ x, y, w: 20 })
      }
    for (const { p, x, y, on, tall } of shown) {
      const text = ar ? p.ar : p.en
      g.direction = ar ? 'rtl' : 'ltr'
      g.font = (on ? '700 17px ' : '700 15px ') + (ar ? 'Cairo' : 'Outfit') + ', sans-serif'
      const tw = g.measureText(text).width + 14
      const detail = p.id === 'market' && v.k >= 1.8
      const tx = detail ? clamp(x, tw / 2 + 6, w - tw / 2 - 6) : x
      let ty = detail ? y - 10 * v.k - 17 : tall > 14 ? y + 15 : y - tall - 10
      if (detail && ty < 14) ty = y + 11 * v.k + 17
      if (taken.some((t) => abs(t.x - tx) < (t.w + tw) / 2 && abs(t.y - ty) < 22)) ty = tall > 14 ? y - tall - 12 : y + 23
      if (taken.some((t) => abs(t.x - tx) < (t.w + tw) / 2 && abs(t.y - ty) < 22) && !on) continue
      taken.push({ x: tx, y: ty, w: tw })
      if (detail) {
        g.beginPath()
        g.moveTo(x, y + (ty > y ? 9 : -9))
        g.lineTo(tx, ty + (ty > y ? -11 : 11))
        g.lineWidth = 1.7
        g.strokeStyle = '#4a2208'
        g.stroke()
      }
      halo(g, text, tx, ty + 1, on ? '#a8320c' : '#2c1d10', 'rgba(255,252,240,.95)', 4.5)
    }
    g.direction = 'inherit'
    this.marketLabels(g, ar, taken, w, h)
    for (const p of [s.pos, s.car]) if (p) {
      const [x, y] = this.screen(p.x, p.z)
      taken.push({ x, y, w: 30 })
    }
    roadNames(g, this.ground.net, v, w, h, taken)
    this.sheet.heights(g, v, w, h, taken)
    if (this.selected?.point) {
      const [x, y] = this.screen(this.selected.x, this.selected.z)
      g.beginPath()
      g.arc(x, y, 8, 0, 7)
      g.fillStyle = '#ff5a1f'
      g.strokeStyle = '#fff'
      g.lineWidth = 3
      g.fill()
      g.stroke()
    }
    if (s.car) {
      const [x, y] = this.screen(s.car.x, s.car.z)
      g.beginPath()
      g.arc(x, y, 7, 0, 7)
      g.fillStyle = '#ffb703'
      g.strokeStyle = '#1d1d1d'
      g.lineWidth = 2
      g.fill()
      g.stroke()
    }
    this.arrow(g, ...this.screen(s.pos.x, s.pos.z), s.yaw, 13)
    furniture(g, v.k, h, ar)
  }
}
const { round } = Math
export { trust }
