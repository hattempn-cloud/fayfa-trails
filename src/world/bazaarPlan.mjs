import { hypot, min, max, abs, cos, sin, atan2, PI, rng, clamp, floor } from '../core.mjs'
// Plan of the Al Nafiah market section. The pin, the ridge and the road are
// measured; lane geometry, levels and shops are a modular interpretation of
// dated visitor photographs, not a survey of the real premises.
export const A = 1619.3,
  B = 1617.09,
  C_ = 1613.86,
  D = 1617.6
export const RISER = 0.17,
  TREAD = 0.33
// The access road is unchanged. The passages are a playable interpretation:
// the original lot generator is retained so revisions after the shops don't
// change the entrance, the approach to the fig, or the random shop seeds.
// Replace the speculative lower return after the lots have been assigned.
const lane = (y,w,a,b,shops=true) => ({y,w,pts:[a,b],shops})
const lanes = [
  lane(A,4.8,[44.2,85.4],[33,83.5]),
  lane(A,3.3,[33,83.5],[21.3,79.9]),
  lane(A,2.95,[21.3,79.9],[10.8,80.65]),
  lane(A,2.85,[10.8,80.65],[4.1,79.4]),
  lane(A,2.8,[-5.7,79.15],[-10.1,79.1]),
  lane(B,2.75,[-14.4,78.2],[-20.6,78.9]),
  lane(B,2.6,[-20.6,78.9],[-24.4,73.2]),
  lane(B,2.85,[-24.4,73.2],[-30.6,73.7]),
  lane(C_,2.36,[-29.03,78.25],[-35.1,84.6]),
  lane(C_,2.8,[-35.1,84.6],[-42.3,85.35],false),
  lane(D,2.8,[.6,71.9],[9.8,66.4]),
  lane(D,2.7,[9.8,66.4],[19.6,66.1]),
  lane(D,2.85,[19.6,66.1],[26.7,69.7]),
  lane(A,2.6,[29.3,72.3],[32.9,83.4]),
  lane(1615.39,2.45,[-35.08,73.7],[-35.08,77.25],false),
  lane(1615.39,2.22,[-33.83,73.7],[-35.08,73.7],false),
  lane(1615.39,2.22,[-35.08,77.25],[-33.5,77.25],false),
  lane(C_,2.24,[-30.45,77.25],[-29.03,78.25],false),
]
// From the lower end to the upper end.
const stairs = [
  { lo:B, hi:A, w:2.6, from:[-14.4,78.2], to:[-10.1,79.1] },
  { lo:1615.39, hi:B, w:2.08, from:[-33.83,73.7], to:[-30.6,73.7] },
  { lo:C_, hi:1615.39, w:2.08, from:[-30.45,77.25], to:[-33.5,77.25] },
  { lo:D, hi:A, w:2.5, from:[.6,71.9], to:[.25,75.3] },
  { lo:D, hi:A, w:2.45, from:[26.7,69.7], to:[29.3,72.3] },
]
const squares = [
  {
    y:A, name:'square', x:-1, z:80.4, r:5.97,
    poly:[[-7.05,78.1],[-2.6,75.55],[1.9,75.25],[5.4,78.6],[5.25,82.65],[3.95,86.5],[-4.7,86.6],[-7.4,82.65]],
  },
  {
    y:C_, name:'lookout', x:-53, z:83.65, r:11.6,
    poly:[
      [-66,81.45],[-64.1,76.92],[-59.4,73.85],[-53.45,72.85],
      [-47.55,74.05],[-44.95,76.42],[-42.65,79.3],[-40.1,82.7],
      [-40.55,90.5],[-44.65,92.7],[-50.45,93.3],[-56,92.85],
      [-61.85,91.55],[-65.2,88.55],
    ],
  },
]
// A three-storey building stands on the bend beside the market, on the side
// of the slope (local knowledge from the project owner, not in the map data).
export const corner = {
  x: 31.8,
  z: 99.3,
  yaw: PI / 2,
  w: 11,
  d: 10.6,
  floors: 3,
  side: 1,
  tone: 0xe6d8bd,
}
// y is the cafe roof. The roots grow from rock at the passage level.
export const tree = { x: -1.48, z: 83.65, y: A+3.85, base:{x:-1.85,z:83.72,y:A} }
export const terrace = [
  [-6.35,83.04],[-5.93,82.03],[-5.12,81.36],[-3.8,80.96],
  [3.1,80.96],[3.1,86.6],[-5.7,86.6],[-6.35,85.33],
]
export const flight = {x:4, w:1.8, z:80.22, n:22, run:5.58}

const seg = (x, z, [ax, az], [bx, bz]) => {
  const dx = bx - ax,
    dz = bz - az,
    t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))
  return hypot(x - ax - dx * t, z - az - dz * t)
}
export const inPoly = (x, z, p) => {
  let c = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > z !== p[j][1] > z &&
      x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      c = !c
  return c
}
const corners = (b, grow = 0) => {
  const c = cos(b.yaw),
    s = sin(b.yaw)
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u, v]) => {
    const a = u * (b.w / 2 + grow),
      d = v * (b.d / 2 + grow)
    return [b.x + c * a + s * d, b.z - s * a + c * d]
  })
}
const apart = (p, q) => {
  for (const poly of [p, q])
    for (let i = 0; i < 4; i++) {
      const a = poly[i],
        b = poly[(i + 1) % 4],
        nx = -(b[1] - a[1]),
        nz = b[0] - a[0]
      const range = (r) => {
        const d = r.map((v) => v[0] * nx + v[1] * nz)
        return [min(...d), max(...d)]
      }
      const [a0, a1] = range(p),
        [b0, b1] = range(q)
      if (a1 <= b0 || b1 <= a0) return true
    }
  return false
}
// Fronts face the lane: local +z of a building points at the paving.
function shops() {
  const out = [],
    r = rng(5417)
  for (let i = 0; i < 4; i++) r()
  const blocked = (b) => {
    const pts = corners(b, 0.02)
    for (let i = 0; i < 4; i++)
      for (let k = 0; k <= 8; k++) {
        const a = pts[i],
          c = pts[(i + 1) % 4],
          x = a[0] + ((c[0] - a[0]) * k) / 8,
          z = a[1] + ((c[1] - a[1]) * k) / 8
        for (const l of lanes) if (seg(x, z, ...l.pts) < l.w / 2 + 0.04) return true
        for (const s of stairs) if (seg(x, z, s.from, s.to) < s.w / 2 + 0.05) return true
        for (const s of squares)
          if (inPoly(x,z,s.poly) || s.poly.some((p,i)=>seg(x,z,p,s.poly[(i+1)%s.poly.length])<.09)) return true
        if (abs(x - corner.x) < corner.d / 2 + 0.4 && abs(z - corner.z) < corner.w / 2 + 0.4) return true
      }
    const q = corners(b, -0.03)
    return out.some((o) => !apart(q, corners(o, -0.03)))
  }
  for (const [li, l] of lanes.entries())
    if (l.shops) for (const side of [-1, 1]) {
      const [a, b] = l.pts,
        L = hypot(b[0] - a[0], b[1] - a[1]),
        dx = (b[0] - a[0]) / L,
        dz = (b[1] - a[1]) / L,
        nx = -dz * side,
        nz = dx * side
      let t = li === 0 ? 2.6 : 0.1
      while (t < L - 2.6) {
        let placed = false
        for (const w of [3.24 + r() * 1.08, 3.15, 2.98]) {
          for (const d of [4.6 + r() * 0.7, 3.7]) {
            if (t + w > L + 1.2) continue
            const off = l.w / 2 + 0.1 + r() * 0.22 + d / 2,
              m = t + w / 2
            const home = {
              x: a[0] + dx * m + nx * off,
              z: a[1] + dz * m + nz * off,
              yaw: atan2(-nx, -nz),
              w,
              d,
              y: l.y,
              lane: li,
              side,
              seed: r(),
            }
            if (blocked(home)) continue
            out.push(home)
            t += w + (r() < 0.25 ? 0.35 : 0.02)
            placed = true
            break
          }
          if (placed) break
        }
        if (!placed) t += 0.5
      }
    }
  // Instead of a ring of kiosks, a short masonry row backs the tree
  // terrace and a pair of corner shops fronts the two stair landings.
  for (const [x,z,yaw,w,d] of [
    [-3.51,89.1,PI,4.08,4.76],[.6,89.1,PI,4.08,4.76],
    [4.3,88.66,PI+.22,3.08,3.6],[-5.19,73.16,-.36,3.75,4.4],
    [-9.48,83.22,PI/2,3.35,3.7],[4.44,74.44,-.75,3.05,3.5]
  ]) {
    const b={x,z,yaw,w,d,y:A,lane:20,side:1,seed:r()}
    if(!blocked(b))out.push(b)
  }
  return out
}
// Keep the original seeded shop lots stable when refining the entrance.
// +u points to the visitor's right, +v out towards the road.
const lots = shops()

// Local testimony places two seats and the old house after four risers.
// The house stands clear of both routes. The widths and exact corners are
// design estimates. Both ways around the house lead to the same view.
export const lower=A-4*RISER
export const taif={x:-21.8,z:79.7,w:6.8,d:6.3,yaw:PI/2,y:lower}
export const taifSeats=[
  {x:-14.73,z:82.62,yaw:PI+.015,width:1.97,lift:0},
  {x:-12.49,z:82.98,yaw:PI-.019,width:1.60,lift:.32},
]
export const seatSteps=[
  {x0:-13.74,x1:-11.42,z0:80.83,z1:83.79,h:.16},
  {x0:-13.49,x1:-11.42,z0:81.24,z1:83.79,h:.32}
]
export const fourSteps={lo:lower,hi:A,w:2.06,from:[-11.86,79.55],to:[-10.1,79.55]}
export const sideRamp={lo:lower,hi:A,x0:fourSteps.from[0],x1:fourSteps.to[0],z0:77.47,z1:78.47}
stairs.splice(0,3,fourSteps)
lanes[4].w=3.04
const front=[-16.46,79.1],rear=[-27.18,79.57],north=[-27.18,74.5],south=[-27.18,85.02]
const bend=[-33.85,85.35]
lanes[5]=lane(lower,3.76,fourSteps.from,front,false)
lanes[6]=lane(lower,3.18,front,[-16.46,74.5],false)
lanes[7]=lane(lower,3.18,lanes[6].pts[1],north,false)
lanes[17]=lane(lower,3.56,north,rear,false)
lanes[14]=lane(lower,3.18,front,[-16.46,85.02],false)
lanes[15]=lane(lower,3.18,lanes[14].pts[1],south,false)
lanes[16]=lane(lower,3.56,south,rear,false)
lanes[8]=lane(lower,3.24,rear,bend,false)
lanes[9]=lane(lower,3.25,bend,[-41.35,85.35],false)
export const houseRoutes=[[6,7,17],[14,15,16]]
// Neither side of Taif House has shop fronts. Keep a second gallery
// on the upper market level behind the left fork. Its length is inferred.
lots.splice(18,3)
const galleryLots=lots.slice(17,21)
squares[1]={name:'lookout',x:-53,z:83.65,y:lower,
  poly:[[-69.3,69.7],[-53.75,69.7],[-53.75,80.9],[-39.25,80.9],[-39.25,95.9],[-69.3,95.9]]}
squares.push({name:'taifCourt',x:-20.4,z:79.69,y:lower,
  poly:[[-29.14,72.66],[-14.39,72.66],[-11.86,76.86],[-11.86,80.76],[-11.36,80.89],[-11.36,83.79],
    [-14.02,86.79],[-29.14,86.79]]})

export const gateYaw=atan2(11.2,1.9)
export const gatePoint=(u,v)=>[44.2+cos(gateYaw)*u+sin(gateYaw)*(v-1.5),
  85.4-sin(gateYaw)*u+cos(gateYaw)*(v-1.5)]
const [gx,gz]=gatePoint(0,-9.08)
lots.push({x:gx,z:gz,w:3.53,d:2.74,y:A,yaw:gateYaw,lane:0,entry:true,side:0,seed:.83})
// Recess the two returns. All four of the original shops still open into
// the court, with enough room at the corners to turn into either alley.
for(const lot of lots) if(lot.lane===0 && !lot.entry){
  const t=lot.side>0?7.08:7.41
  const [x,z]=gatePoint(lot.side*4,-t)
  if(hypot(lot.x-x,lot.z-z)>2)continue
  const back=lot.d/2+abs((lot.x-gx)*cos(gateYaw)-(lot.z-gz)*sin(gateYaw))
  const inside=lot.side>0?4.85:4.59
  lot.d=back-inside
  ;[lot.x,lot.z]=gatePoint(lot.side*(inside+lot.d/2),-t)
}
// Split inside the court and keep the broad path aligned with the shop fronts.
lanes[0].pts[1]=gatePoint(0,-2.12)
lanes[1].pts[0]=gatePoint(3.11,-11.90)
// The walk at 00:04–00:24 follows one long, nearly level row. The
// connector to the lower stair is recessed behind a covered opening.
lanes[13].pts[1]=gatePoint(2.69,-14.70)
lanes[13].w=2.02
lanes[1].w=4.05
lanes[2].w=4.52
lanes[3].w=4.43
lanes[2].pts[1]=lanes[3].pts[0]=gatePoint(.04,-32.22)
const moveFront=(b,u,v,yaw,w,d)=>{
  const [x,z]=gatePoint(u,v)
  Object.assign(b,{x:x-sin(yaw)*d/2,z:z-cos(yaw)*d/2,yaw,w,d})
}
// Only the simulated internal lots move. Keep their four openings parallel
// to the new through lane instead of facing the passage behind the shop.
const entryRows=lots.filter(b=>b.lane===1)
const spine=gateYaw+atan2(1.52,10.1)
moveFront(lots.find(b=>b.lane===0&&b.side===1&&b.d>4),4.85,-3.18,gateYaw-PI/2,4.16,2.57)
for(const [i,u,v,w,d] of [[0,.368,-14.47,3.82,4.36],[1,-.217,-18.57,4.05,4.24],
  [2,4.584,-17.9,3.58,2.72],[3,4.044,-21.38,3.42,3.52]]){
  const b=entryRows[i]
  moveFront(b,u,v,spine-b.side*PI/2,w,d)
}
moveFront(lots.find(b=>b.lane===13),8.39,-13.91,gateYaw+PI-.085,3.80,3.62)
const farther=lots.filter(b=>b.lane===2 || b.lane===3)
for(const [i,u,v,w,d] of [[0,-.952,-23.43,3.36,3.18],[1,-1.52,-26.97,3.71,4.97],
  [2,-2.06,-30.44,3.23,4.83],[3,3.49,-24.84,3.52,4.29],[4,2.95,-28.61,4.06,3.68],
  [5,-2.55,-33.99,3.41,4.77],[6,2.20,-33.45,3.48,3.07],[7,1.85,-36.88,3.35,2.72]]){
  const b=farther[i], angle=i>=5?.105:.151
  moveFront(b,u,v,gateYaw+angle-b.side*PI/2,w,d)
}
const branch=(points,width)=>{
  const route=[lanes[0].pts[1],...points.map(p=>gatePoint(...p))]
  for(let i=1;i<route.length;i++){
    const l=lane(A,width[i-1],route[i-1],route[i],false)
    l.fork=true
    lanes.push(l)
  }
  return route
}
// The visitor's right is the broad through route. A secondary gallery sits
// under the building to the left of a flight. Its far end is inferred.
export const leftFork=branch([[0,-5.6],[-3.63,-6.75],[-3.73,-8.28],[-3.73,-10.55],
  [-5.65,-10.64]],[4.8,2.45,1.70,1.54,1.86])
export const rightFork=branch([[.885,-4.13],[1.95,-5.95],[2.91,-7.98],
  [3.105,-9.81],[3.11,-11.90]],[3.05,3.14,3.02,2.96,3.12])
const gallery=lane(A,2.69,[31.3,88.78],[16.21,88.78])
gallery.covered=true
for (const [i,b] of galleryLots.entries()){
  const w=[3.65,3.62,3.74,3.73][i], d=4.15
  Object.assign(b,{x:[29.3,25.6,21.9,18.05][i],z:90.13+d/2,y:A,w,d,yaw:PI,
    side:1,lane:lanes.length,covered:true})
}
lanes.push(gallery)
export const gateSteps={from:gatePoint(-2.34,-7.98),to:gatePoint(-2.34,-10.94),lo:A,hi:A+16*.17,w:1.04}
export const plan = { lanes, stairs, squares, shops: lots, corners }
// Cream and pale blue houses that overlook the lanes in the photographs.
export const neighbours = [
  corner,
  { x: 71, z: 64, yaw: 0.2, w: 14, d: 11, floors: 4, tone: 0xf1e7cf },
  { x: 73, z: 103, yaw: -0.35, w: 13, d: 10, floors: 3, tone: 0xc9dce4 },
  { x: 24, z: 50, yaw: 0.1, w: 13, d: 10, floors: 4, tone: 0xf4efe2 },
  { x: -20, z: 56, yaw: -0.15, w: 12, d: 9.5, floors: 3, tone: 0xe9d5ae },
  { x: 2, z: 104, yaw: 0.06, w: 13, d: 10, floors: 4, tone: 0xd3e2e6 },
  { x: -28, z: 102, yaw: 0.2, w: 11, d: 9, floors: 3, tone: 0xf3ead8 },
]
const level = (s, x, z) => {
  const dx = s.to[0] - s.from[0],
    dz = s.to[1] - s.from[1],
    L = hypot(dx, dz),
    t = ((x - s.from[0]) * dx + (z - s.from[1]) * dz) / L,
    o = abs((x - s.from[0]) * -dz + (z - s.from[1]) * dx) / L
  return { t, o, L }
}
export function stairSteps(s) {
  const n = Math.round((s.hi - s.lo) / RISER)
  return { n, rise: (s.hi - s.lo) / n }
}
// Walking height of the paving, or -Infinity outside it.
export function pavement(x, z) {
  if (x < -70 || x > 47 || z < 58 || z > 106) return -Infinity
  const r=sideRamp
  if(x>=r.x0 && x<=r.x1 && z>=r.z0 && z<=r.z1)
    return r.lo+(r.hi-r.lo)*(x-r.x0)/(r.x1-r.x0)
  let y = -Infinity
  for(const s of seatSteps)if(x>=s.x0 && x<=s.x1 && z>=s.z0 && z<=s.z1)y=lower+s.h
  for (const s of squares) if (inPoly(x, z, s.poly)) y = max(y, s.y)
  for (const l of lanes) {
    // The top of the short flight has a straight nosing, not a round end.
    if(l===lanes[4] && x<fourSteps.to[0])continue
    if(seg(x,z,...l.pts)<l.w/2+.2)y=max(y,l.y)
  }
  for (const s of stairs) {
    const { t, o, L } = level(s, x, z)
    if (o > s.w / 2 + 0.06 || t < -0.02 || t > L + 0.02) continue
    const { n, rise } = stairSteps(s)
    // Stair flights cut through the paving of the upper level.
    y = s.lo + rise * clamp(floor((t / L) * n) + 1, 1, n)
  }
  return y
}
export function shapeGround(ground, W, H, CELL, HX, HZ) {
  const plots = [
    {p:corners(taif,.32),y:lower},
    ...plan.shops.map((b) => ({ p: corners(b, 0.3), y: b.y })),
    ...squares.map((s) => ({ p: s.poly, y: s.y })),
    ...lanes.map((l) => ({ l, y: l.y })),
    ...stairs.map((s) => ({ s, y: s.lo })),
  ]
  const edge = (x, z, p) => {
    let d = 1e9
    for (let i = 0; i < p.length; i++) d = min(d, seg(x, z, p[i], p[(i + 1) % p.length]))
    return inPoly(x, z, p) ? -d : d
  }
  for (let j = floor((40 + HZ) / CELL); j <= (124 + HZ) / CELL; j++)
    for (let i = floor((-74 + HX) / CELL); i <= (60 + HX) / CELL; i++) {
      const x = i * CELL - HX,
        z = j * CELL - HZ,
        k = j * W + i
      if (ground.gap[k] < 1.2) continue
      let low = 1e9,
        lo = -1e9,
        hi = 1e9
      for (const q of plots) {
        const d = q.p
          ? edge(x, z, q.p)
          : q.l
            ? seg(x, z, ...q.l.pts) - q.l.w / 2
            : seg(x, z, q.s.from, q.s.to) - q.s.w / 2
        // Stay below every floor within reach of this cell.
        if (d < 1.6) low = min(low, q.y - 0.3)
        lo = max(lo, q.y - 0.5 - max(0, d - 0.6) * 1.9)
        hi = min(hi, q.y - 0.3 + max(0, d - 1.4) * 2.2)
      }
      const h = ground.h
      if (low < 1e9) h[k] = low
      else h[k] = clamp(h[k], min(lo, hi), hi)
      if (low < 1e9 || hi - (lo + 0.2) < 9) ground.yard[k] = 255
    }
}
