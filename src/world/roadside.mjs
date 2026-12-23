import * as T from 'three'
import { min, max, abs, floor, clamp, hypot, noise } from '../core.mjs'
import { earth } from './shade.mjs'
// Retaining walls above the road, parapets and rails on the valley side.
// They appear where the ground really rises or falls beside the road, never
// across a junction. The same records drive the drawing and the collisions.
const CHUNK = 160
export const PARAPET = 0,
  RAIL = 1,
  WALL = 2,
  FOOTING = 3
export function survey(net, ground) {
  const out = [],
    { x, y, z } = net
  const probe = {}
  for (const e of net.edges) {
    if (e.cls > 5) continue
    for (const side of [-1, 1]) {
      let last = null,
        foot = null
      for (let i = e.from; i <= e.to; i++) {
        const a = max(e.from, i - 1),
          b = min(e.to, i + 1),
          l = hypot(x[b] - x[a], z[b] - z[a]) || 1,
          nx = (-(z[b] - z[a]) / l) * side,
          nz = ((x[b] - x[a]) / l) * side
        const at = (d) => ground.lattice(x[i] + nx * (e.half + d), z[i] + nz * (e.half + d)) - y[i]
        const up = at(5.5),
          down = min(at(5.5), at(9))
        let kind = -1
        if (up > 1.9) kind = WALL
        else if (down < -1.7) {
          const n = noise(e.id * 3.1 + net.s[i] * 0.006, side * 7)
          kind = e.cls < 2 ? (n > 0.12 ? RAIL : PARAPET) : n > -0.25 ? PARAPET : -1
        }
        if (kind === WALL && noise(x[i] * 0.012, z[i] * 0.012) < -0.38) kind = -1
        const off = e.half + (kind === WALL ? 1.95 : 1.05),
          px = x[i] + nx * off,
          pz = z[i] + nz * off
        // Leave openings for side roads, yards and other branches.
        if (kind >= 0) {
          const other = this_near(net, px, pz, e.id, probe)
          const k = floor((pz + 2560) / 2 + 0.5) * 2401 + floor((px + 2400) / 2 + 0.5)
          if (other < (kind === WALL ? 1.6 : 2.4) || (kind !== WALL && ground.yard[k] > 120)) kind = -1
        }
        const post = {
          x: px,
          z: pz,
          nx,
          nz,
          y: y[i],
          up: kind === WALL ? clamp(up * 0.62 + 0.4, 1.3, 4) : 0,
          kind,
        }
        if (last && last.kind === kind && kind >= 0)
          out.push({ a: last, b: post, kind, cls: e.cls, side, s0: net.s[i - 1], s: net.s[i] })
        last = post
        // Masonry under a road edge that stands clear of the ground.
        const ex = x[i] + nx * (e.half + 0.5),
          ez = z[i] + nz * (e.half + 0.5),
          base = { x: ex, z: ez, nx, nz, y: y[i], drop: y[i] - ground.soil(ex, ez) }
        if (foot && max(foot.drop, base.drop) > 0.45 && ground.inside(ex, ez, 4))
          out.push({ a: foot, b: base, kind: FOOTING, cls: e.cls, side, s0: net.s[i - 1], s: net.s[i] })
        foot = base
      }
    }
  }
  return out
}
// Distance to any carriageway other than the wall's own.
function this_near(net, px, pz, id) {
  const list = net.cells.get(floor(px / 16) * 4096 + floor(pz / 16))
  let best = 99
  if (!list) return best
  for (let k = 0; k < list.length; k += 2) {
    if (list[k] === id) {
      // The same road folding back on itself still counts when close.
      const i = list[k + 1],
        d = away(net, i, px, pz) - net.edges[id].half
      if (d < 0.6) return d
      continue
    }
    best = min(best, away(net, list[k + 1], px, pz) - net.edges[list[k]].half)
  }
  return best
}
function away({ x, z }, i, px, pz) {
  const dx = x[i + 1] - x[i],
    dz = z[i + 1] - z[i],
    t = clamp(((px - x[i]) * dx + (pz - z[i]) * dz) / (dx * dx + dz * dz || 1e-6))
  return hypot(px - x[i] - dx * t, pz - z[i] - dz * t)
}
const vertexHead = 'attribute vec3 aSkin;varying vec3 vSkin;\n'
const head = 'varying vec3 vSkin;\n'
// Skin: metres along, metres up, and finish (0 stone, 1 concrete, 2 steel, 3 grass).
const color = `
 float away=length(cameraPosition-vW);
 float closeSkin=1.-smoothstep(28.,103.,away);
 vec4 q0=texture2D(uNoise,vSkin.xy*vec2(.021,.05)),q1=texture2D(uNoise,vSkin.xy*vec2(.19,.03));
 vec3 course=texture2D(uStone,vSkin.xy*.36).rgb/vec3(.249,.191,.13);
 vec3 blocks=texture2D(uStoneN,vSkin.xy*.36).rgb;
 float joints=blocks.z*1.06;
 float runoff=smoothstep(.51,.69,q1.r*.64+q0.r*.36);
 float footShade=smoothstep(-.14,.61,vSkin.y+.16*(q0.g-.5));
 vec3 masonry=vec3(.243,.211,.179)*mix(vec3(1.),course,.79)*joints*joints*(.74+.46*q0.a);
 vec3 moss=texture2D(uGroundCover,vSkin.xy*.41).rgb*vec3(.42,.55,.4);
 masonry=mix(masonry,moss,smoothstep(.52,.72,q0.r*.7+q1.r*.3+.086*(1.-footShade))*.7);
 masonry*=(.67+.33*footShade)*(1.-.15*runoff-.22*uRain);
 vec3 castTone=texture2D(uConcrete,vSkin.xy*vec2(.12,.31)).rgb*vec3(1.5,1.5,1.72);
 vec3 poured=castTone*(.62+.5*q0.r+.2*q1.g);
 // Black and white kerb paint, worn on the exposed corners.
 vec2 aa=max(vec2(.001),fwidth(vSkin.xy))*.55;
 float bands=1.-smoothstep(.5-aa.x,.5+aa.x,abs(mod(vSkin.x,2.)-1.5));
 float striping=smoothstep(.095,.12,vSkin.y)*(1.-smoothstep(.7,.765,vSkin.y));
 float chips=smoothstep(.53,.67,q0.a*.45+q1.a*.37+q1.g*.18);
 poured=mix(poured,mix(vec3(.022,.024,.026),vec3(.55,.535,.485),bands),striping*(.92-.55*chips)*(.83+.17*closeSkin));
 float seam=abs(mod(vSkin.x,4.)-2.);
 float gap=(1.-smoothstep(.009-aa.x,.009+aa.x,seam))*min(1.,.012/aa.x);
 poured*=(.7+.3*footShade)*(1.-.27*gap*closeSkin-.19*runoff-.18*uRain);
 vec3 zinc=vec3(.18,.193,.207)*(.72+.52*q0.a+.23*(q1.g-.5));
 // Reflective amber inserts along the steel beams.
 vec2 offsetPlate=abs(vec2(mod(vSkin.x,8.)-4.,vSkin.y-.6));
 vec2 plate=1.-smoothstep(vec2(.104,.052)-aa,vec2(.104,.052)+aa,offsetPlate);
 float marker=plate.x*plate.y*closeSkin*min(1.,.104/aa.x)*min(1.,.052/aa.y);
 zinc=mix(zinc,vec3(.82,.255,.017),marker);
 diffuseColor.rgb=vSkin.z<.5?masonry:vSkin.z<1.5?poured:vSkin.z<2.5?zinc:moss*vec3(1.75,1.2,1.5);
`
const normal = `
 vec3 baseWall=normalize(normal*mat3(viewMatrix));
 vec2 pits=vSkin.z<.5?(blocks.xy-.5)*1.36:
            vSkin.z<1.5?(q1.ga-.5)*.18:vec2(0.);
 vec3 wallN=normalize(surfaceFrame(baseWall,vW,vSkin.xy)*vec3(pits*closeSkin,1.));
 normal=normalize(mat3(viewMatrix)*wallN);
`
const metal = `
 if(vSkin.z>1.5&&vSkin.z<2.5){
  // Overlap seams and two pairs of fasteners per four-metre span.
  vec2 fastener=vec2(seam-.066,abs(vSkin.y-.6)-.077);
  float pixel=max(aa.x,aa.y);
  float ring=1.-smoothstep(.026-pixel,.026+pixel,length(fastener));
  float bolt=1.-smoothstep(.018-pixel,.018+pixel,length(fastener+vec2(.002,-.004)));
  float hardware=(.28*bolt-.27*ring)*min(1.,.018/pixel)-.26*gap;
  outgoingLight*=1.+closeSkin*hardware;
  vec3 rz=reflect(normalize(vW-cameraPosition),wallN);
  float sunlit=clamp(reflectedLight.directDiffuse.r/max(.001,diffuseColor.r),0.,1.);
  outgoingLight+=(1.-marker)*(skyTint(rz)*(.066+.082*smoothstep(-.07,.04,rz.y))
      +uSunlight*uSunPower*sunlit*pow(max(0.,dot(rz,uSun)),59.)*.21);
  outgoingLight+=sunlit*bolt*.13*min(1.,.018/pixel)*uSunlight;
  if(uDusk>.09) outgoingLight+=marker*vec3(3.5,1.1,.12)*mainBeams(vW)*beamsPower();
 }
`
class Skin {
  constructor() {
    this.p = []
    this.k = []
    this.i = []
  }
  // A quad between two posts: corner offsets are (across, height).
  strip(a, b, NX, NZ, [o0, h0], [o1, h1], s0, s1, finish) {
    const n = this.p.length / 3,
      run = h1 === h0 ? Math.abs(o1 - o0) : h1 - h0
    for (const [q, s] of [
      [a, s0],
      [b, s1],
    ])
      for (const [o, h, v] of [
        [o0, h0, h0],
        [o1, h1, h0 + run],
      ]) {
        // Neighbouring pieces share the normal of their common post.
        this.p.push(q.x + (q.nx ?? NX) * o, q.y + h, q.z + (q.nz ?? NZ) * o)
        this.k.push(s, v, finish)
      }
    this.i.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
  }
}
export class Roadside {
  constructor(net, ground, solids) {
    this.group = new T.Group()
    this.group.name = 'Road furniture'
    this.ground = ground
    this.items = survey(net, ground)
    this.cells = new Map()
    for (const it of this.items) {
      const k = floor(it.a.x / CHUNK) * 4096 + floor(it.a.z / CHUNK)
      if (!this.cells.has(k))
        this.cells.set(k, {
          items: [],
          x: (floor(it.a.x / CHUNK) + 0.5) * CHUNK,
          z: (floor(it.a.z / CHUNK) + 0.5) * CHUNK,
        })
      this.cells.get(k).items.push(it)
      if (it.kind === FOOTING) continue
      const h = it.kind === WALL ? max(it.a.up, it.b.up) : it.kind === RAIL ? 0.78 : 0.82
      solids?.wall(
        it.a.x,
        it.a.z,
        it.b.x,
        it.b.z,
        it.kind === WALL ? 0.35 : 0.17,
        min(it.a.y, it.b.y) - 1.5,
        max(it.a.y, it.b.y) + h
      )
    }
    this.material = earth(
      'roadside',
      { vertexHead, head, vertex: 'vSkin=aSkin;', color, normal, light: metal },
      { side: T.DoubleSide }
    )
  }
  build(cell) {
    const g = new Skin()
    for (const { a, b, kind, side, s0, s, cls } of cell.items) {
      const dx = b.x - a.x,
        dz = b.z - a.z,
        l = hypot(dx, dz) || 1,
        nx = (-dz / l) * side,
        nz = (dx / l) * side
      // The inside and outside of a bend have different lengths. Anchor
      // both sides to the centreline so stripes join at each post.
      const e0 = s0,
        e1 = s
      if (kind === WALL) {
        const A = { ...a },
          B = { ...b }
        const n = g.p.length / 3
        // Battered face with a coping; both follow the height of the bank.
        for (const [q, t] of [
          [A, e0],
          [B, e1],
        ]) {
          const h = q.up
          for (const [o, y, v, finish = 0] of [
            [0, -0.3, -0.3],
            [h * 0.09, h, h],
            [h * 0.09 - 0.07, h, h + 0.07],
            [h * 0.09 - 0.07, h + 0.16, h + 0.23],
            [h * 0.09 + 0.42, h + 0.16, h + 0.72],
            // Backfill, covered with grass, runs into the bank.
            [h * 0.09 + 0.42, h + 0.15, 0, 3],
            [3.9, h + 0.12, 3.5, 3],
          ]) {
            g.p.push(q.x + (q.nx ?? nx) * o, q.y + y, q.z + (q.nz ?? nz) * o)
            g.k.push(t, v, finish)
          }
        }
        for (const q of [0, 1, 2, 3, 5])
          g.i.push(n + q, n + q + 1, n + q + 7, n + q + 1, n + q + 8, n + q + 7)
      } else if (kind === FOOTING) {
        const deep = max(a.drop, b.drop) + 0.5
        g.strip(a, b, nx, nz, [0.12, -deep], [0, -0.33], e0, e1, 0)
      } else if (kind === PARAPET) {
        const stone = cls > 1 ? 0 : 1,
          h = stone ? 0.81 : 0.72
        g.strip(a, b, nx, nz, [-0.2, -0.5], [-0.13, h], e0, e1, stone)
        g.strip(a, b, nx, nz, [-0.13, h], [0.13, h], e0, e1, stone)
        g.strip(a, b, nx, nz, [0.13, h], [0.2, -1.6], e0, e1, stone)
      } else {
        // W-beam on posts.
        const w = [
          [0.03, 0.44],
          [-0.05, 0.5],
          [0.02, 0.6],
          [-0.05, 0.7],
          [0.03, 0.76],
        ]
        for (let q = 1; q < w.length; q++) g.strip(a, b, nx, nz, w[q - 1], w[q], e0, e1, 2)
        const m = {
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          z: (a.z + b.z) / 2,
        }
        for (const post of [a, m]) {
          // Folded steel channel, including the returns seen end-on.
          const q = { x: post.x, y: post.y, z: post.z }
          const r = {
            x: q.x + (dx / l) * 0.12,
            y: q.y,
            z: q.z + (dz / l) * 0.12,
          }
          g.strip(q, r, nx, nz, [0.032, -0.7], [0.032, 0.78], 0, 0.12, 2)
          for (const face of [q, r]) {
            const end = { x: face.x + nx * 0.095, y: face.y, z: face.z + nz * 0.095 }
            g.strip(face, end, nx, nz, [0.032, -0.7], [0.032, 0.78], 0, 0.095, 2)
          }
        }
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(g.p, 3))
    geo.setAttribute('aSkin', new T.Float32BufferAttribute(g.k, 3))
    geo.setIndex(g.i)
    const flat = geo.toNonIndexed()
    flat.computeVertexNormals()
    geo.dispose()
    const mesh = new T.Mesh(flat, this.material)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  update(eye, reach) {
    const moved = !this.lastEye || this.lastEye.distanceToSquared(eye) > CHUNK * CHUNK
    this.lastEye ??= new T.Vector3()
    this.lastEye.copy(eye)
    let budget = this.primed && !moved ? 1 : 1e9
    this.primed = true
    for (const c of this.cells.values()) {
      const d = max(abs(eye.x - c.x), abs(eye.z - c.z)) - CHUNK / 2
      if (d < reach) {
        if (!c.mesh && budget-- > 0) this.group.add((c.mesh = this.build(c)))
      } else if (c.mesh && d > reach + 90) {
        this.group.remove(c.mesh)
        c.mesh.geometry.dispose()
        c.mesh = null
      }
    }
  }
}
