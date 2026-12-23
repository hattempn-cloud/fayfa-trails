import * as T from 'three'
import { C, max, min, abs, floor, cos, sin, TAU, rng, noise, clamp, hypot, sqrt } from '../core.mjs'
import { models } from '../branches.mjs'
import { groundMeshes } from '../botany.mjs'
import { U, lam } from '../light.mjs'
import { meshGeometry } from '../core.mjs'
import { flora } from '../../assets/blender/flora.mjs'
import { plantGeometry } from './sculpted.mjs'
import { HX, HZ, CELL, W } from './ground.mjs'
// Deterministic planting by 64 m squares. Tree density follows the land
// cover classes and greenness; nothing grows on roads, yards or roofs.
const CHUNK = 64,
  GRASS = 16
const hash = (i, j, k) =>
  (Math.imul(i + 911, 73856093) ^ Math.imul(j + 577, 19349663) ^ Math.imul(k, 83492791)) >>> 0
const tints = [0xb7c49c, 0xd8e2b2, 0xa9bd9a, 0xe4dfae, 0xc4d7a8].map((c) => C(c))

class Pool {
  constructor(geometry, material, capacity, cast = false) {
    this.mesh = new T.InstancedMesh(geometry, material, capacity)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    this.mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = cast
    this.mesh.receiveShadow = true
    this.capacity = capacity
    this.n = 0
  }
  clear() {
    this.n = 0
  }
  // Plant records are x, y, z, width, height, yaw, tint and brightness.
  put(a, k) {
    if (this.n >= this.capacity) return
    const m = this.mesh.instanceMatrix.array,
      q = this.n * 16,
      c = this.mesh.instanceColor.array,
      p = this.n++ * 3
    const co = cos(a[k + 5]) * a[k + 3],
      si = sin(a[k + 5]) * a[k + 3]
    m[q] = co
    m[q + 1] = 0
    m[q + 2] = -si
    m[q + 3] = 0
    m[q + 4] = 0
    m[q + 5] = a[k + 4]
    m[q + 6] = 0
    m[q + 7] = 0
    m[q + 8] = si
    m[q + 9] = 0
    m[q + 10] = co
    m[q + 11] = 0
    m[q + 12] = a[k]
    m[q + 13] = a[k + 1]
    m[q + 14] = a[k + 2]
    m[q + 15] = 1
    const t = tints[a[k + 6] | 0],
      b = a[k + 7]
    c[p] = t.r * b
    c[p + 1] = t.g * b
    c[p + 2] = t.b * b
  }
  flush() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    for (const [a, s] of [
      [this.mesh.instanceMatrix, 16],
      [this.mesh.instanceColor, 3],
    ]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * s)
      a.needsUpdate = true
    }
  }
}
export class Plants {
  constructor(ground, level) {
    this.ground = ground
    this.group = new T.Group()
    this.group.name = 'Plants'
    this.trees = new Map()
    this.turf = new Map()
    this.keepOut = []
    const kinds = models()
    this.bark = kinds.map((k) => new Pool(k.trunk, k.bark, 260, true))
    this.leaf = kinds.map((k) => new Pool(k.branches, k.mat, 260, true))
    this.far = kinds.map((k) => new Pool(k.proxy.geo, k.proxy.mat, 6000, false))
    const g = groundMeshes()
    this.low = ['sward0', 'sward1', 'fern0', 'verge0', 'violets0', 'rockA0', 'rockA1'].map((n) => {
      const pool = new Pool(g[n].geo, g[n].mat, n.startsWith('sward') ? 7000 : 520, n.startsWith('rock'))
      pool.name = n
      return pool
    })
    // The Blender palette is linear. Each species uses a single instanced draw.
    const shrub = lam('herb', { side:T.DoubleSide })
    this.extras = flora.map(({positions, indices, colors, normals, name}, i) => {
      const geo = i === 2 ? plantGeometry('Coffee') : meshGeometry(positions, indices, colors, null, normals)
      const pool = new Pool(geo, shrub, [860,112,84][i], i>0)
      pool.mesh.name = name
      return pool
    })
    // Turf and loose stones along the road edge, from blender/verge.py.
    const mineral = lam('')
    this.edge = [['Turf clump',1500],['Dry clump',620],['Stone A',150],['Stone B',150],['Stone C',150]].map(([name,n],i) => {
      const pool = new Pool(plantGeometry(name), i<2 ? shrub : mineral, n, i>1)
      pool.mesh.name = name
      return pool
    })
    this.margins = new Map()
    for (const p of [...this.bark, ...this.leaf, ...this.far, ...this.low, ...this.extras, ...this.edge]) this.group.add(p.mesh)
    this.configure(level)
    this.last = new T.Vector3(1e9, 0, 0)
    this.lastLow = new T.Vector3(1e9, 0, 0)
  }
  configure({ detail = 60, trees = 460, sparse = 1100, bushes = 210, grass = 34 }) {
    this.reach = { detail, trees, sparse, bushes, grass }
    this.last?.set(1e9, 0, 0)
    this.lastLow?.set(1e9, 0, 0)
  }
  free(x, z) {
    const g = this.ground
    if (!g.inside(x, z, 12)) return false
    const k = floor((z + HZ) / CELL + 0.5) * W + floor((x + HX) / CELL + 0.5)
    if (g.gap[k] < 2.4 || g.yard[k] > 60) return false
    for (const o of this.keepOut) if (hypot(x - o.x, z - o.z) < o.r) return false
    return true
  }
  grove(i, j) {
    const key = i * 4096 + j
    let a = this.trees.get(key)
    if (a) return a
    const r = rng(hash(i, j, 3)),
      g = this.ground,
      out = [[], [], []]
    for (let q = 0; q < 3; q++) r()
    const cell = 7.1,
      n = floor(CHUNK / cell)
    for (let v = 0; v < n; v++)
      for (let u = 0; u < n; u++) {
        const x = i * CHUNK + (u + 0.1 + 0.8 * r()) * cell,
          z = j * CHUNK + (v + 0.1 + 0.8 * r()) * cell,
          chance = r(),
          pick = r(),
          size = r(),
          yaw = r() * TAU,
          tint = floor(r() * tints.length),
          glow = 0.56 + r() * 0.36
        if (!this.free(x, z)) continue
        const wood = g.mask('trees', x, z),
          lush = g.softAt(x, z, 2),
          bench = g.softAt(x, z, 0),
          clump = noise(x * 0.021, z * 0.021) * 0.5 + 0.5
        const tree = wood * 1.05 * (0.55 + clump) + lush * 0.3 * clump + 0.03,
          bush = 0.2 + lush * 0.5 + wood * 0.2
        const y = g.soil(x, z)
        // Acacia types prefer dry ground; olive and juniper the wetter slopes.
        const type = pick < 0.24 + 0.22 * (1 - lush) ? 1 : pick < 0.68 ? 0 : 2
        if (chance < tree) {
          const h = (3.4 + 4.6 * size * size + 1.6 * wood) * (bench > 0.5 ? 0.86 : 1)
          out[type].push(x, y - 0.12 * h * 0.4, z, h * (0.92 + 0.36 * r()), h, yaw, tint, glow, 0)
        } else if (chance < tree + bush * (1 - bench * 0.42)) {
          const h = 1.5 + 2 * size
          out[type === 1 ? 2 : type].push(
            x,
            y - h * 0.37,
            z,
            h * (0.95 + 0.4 * r()),
            h,
            yaw,
            tint,
            glow * 0.9,
            1
          )
        }
      }
    a = out.map((o) => new Float32Array(o))
    this.trees.set(key, a)
    if (this.trees.size > 2400) this.trees.delete(this.trees.keys().next().value)
    return a
  }
  sod(i, j) {
    const key = i * 65536 + j
    let a = this.turf.get(key)
    if (a) return a
    const r = rng(hash(i, j, 11)),
      g = this.ground,
      out = []
    for (let q = 0; q < 3; q++) r()
    for (let k = 0; k < 330; k++) {
      const x = (i + r()) * GRASS,
        z = (j + r()) * GRASS,
        u = r(),
        s = r(),
        yaw = r() * TAU,
        c = r()
      const drift = noise(x * 0.16, z * 0.15) + 0.4 * noise(x * 0.6, z * 0.6)
      if (drift < -0.62 + c * 0.5 || !this.free(x, z)) continue
      const bench = g.softAt(x, z, 0),
        lush = g.softAt(x, z, 2)
      if (abs(g.soil(x + 0.35, z) - g.soil(x - 0.35, z)) > 0.8 || abs(g.soil(x, z + 0.35) - g.soil(x, z - 0.35)) > 0.8)
        continue
      let kind =
        u < 0.58 ? 0 : u < 0.93 ? 1 : u < 0.945 ? 2 : u < 0.968 ? 3 : u < 0.975 ? 4 : u < 0.988 ? 5 : 6
      if (kind >= 5 && (bench > 0.33 || g.slope(x,z,1)>.45)) kind = 0
      const h =
        kind < 2
          ? 0.34 + 0.5 * s * (0.6 + lush)
          : kind === 2
            ? 0.8 + s
            : kind < 5
              ? 0.6 + s * 0.6
              : 0.5 + 1.8 * s * s
      out.push(
        x,
        g.soil(x, z) - h * (kind >= 5 ? 0.3 : 0.1),
        z,
        h * (0.85 + 0.5 * c),
        h * (kind >= 5 ? 0.75 : 1),
        yaw,
        floor(c * tints.length),
        0.62 + 0.5 * s,
        kind
      )
    }
    // A distinct stream keeps this foliage independent of existing tree positions.
    const rand = rng(hash(i,j,87)), hit = {}
    for(let k=0;k<286;k++) {
      const x=(i+rand())*GRASS, z=(j+rand())*GRASS
      if(!g.inside(x,z,12) || (abs(x-8)<79 && abs(z-82)<40)) continue
      const node=floor((z+HZ)/CELL+.5)*W+floor((x+HX)/CELL+.5)
      if(g.yard[node]>20 || g.gap[node]<-1) continue
      const gap=g.gap[node]>6 ? 10 : g.net.near(x,z,hit).gap
      if(gap<.58) continue
      const verge=gap<2.65, bench=g.softAt(x,z,0)
      const stand=.58*noise(x*.38,z*.38)+.42*noise(x*.11,z*.11)
      if(rand()>(verge ? .33 : .19+.1*bench)+stand*.64) continue
      const u=rand(), type=bench>.53&&gap>3&&stand>-.2&&u<.23?2:u>.984&&gap>.94?1:0
      const y=g.soil(x,z), d=type===2?.37:.2
      if(abs(g.soil(x+d,z)-g.soil(x-d,z))>d*1.9 || abs(g.soil(x,z+d)-g.soil(x,z-d))>d*1.9) continue
      const size=(.61+.63*rand())*(verge&&type===0 ? .73 : 1)
      out.push(x,y-.035,z,size,size*(.91+.2*rand()),rand()*TAU,floor(rand()*tints.length),(type===2?.68:.48)+rand()*.38,7+type)
    }
    a = new Float32Array(out)
    this.turf.set(key, a)
    if (this.turf.size > 900) this.turf.delete(this.turf.keys().next().value)
    return a
  }
  // Short grass and stones between the kerb and the foot of a wall. Only
  // nearby squares are needed. Nothing here reaches onto the asphalt.
  margin(i, j) {
    const key = i * 65536 + j
    let a = this.margins.get(key)
    if (a) return a
    const rand = rng(hash(i, j, 131)), g = this.ground, hit = {}, out = []
    for (let k = 0; k < 1500; k++) {
      const x = (i + rand()) * GRASS, z = (j + rand()) * GRASS,
        pick = rand(), size = rand(), yaw = rand() * TAU, tone = rand()
      if (!g.inside(x, z, 12) || (abs(x - 8) < 79 && abs(z - 82) < 40)) continue
      const node = floor((z + HZ) / CELL + 0.5) * W + floor((x + HX) / CELL + 0.5)
      if (g.yard[node] > 20 || g.gap[node] < -1 || g.gap[node] > 6) continue
      const gap = g.net.near(x, z, hit).gap
      if (gap < 0.5 || gap > 4.2) continue
      const patch = noise(x * 0.55, z * 0.55) * 0.6 + noise(x * 0.13, z * 0.13) * 0.4
      const rocky = noise(x * 0.09 + 40, z * 0.09)
      let kind = -1
      if (pick < 0.03 + 0.05 * max(0, rocky) && gap > 0.95) kind = 2 + floor(tone * 3)
      else if (pick > 0.36 - patch * 0.5 + 0.12 * max(0, gap - 1.9)) kind = tone < 0.24 + 0.3 * rocky ? 1 : 0
      if (kind < 0) continue
      const y = g.soil(x, z), d = 0.17
      if (abs(g.soil(x + d, z) - g.soil(x - d, z)) > 0.36 || abs(g.soil(x, z + d) - g.soil(x, z - d)) > 0.36) continue
      // Growth is shorter where wheels run off the edge.
      const s = kind < 2 ? (0.62 + 0.62 * size) * min(1, 0.55 + 0.4 * gap) : 0.1 + 0.27 * size * size * min(1.5, gap)
      out.push(x, y - (kind < 2 ? 0.012 : s * 0.16), z, s, s * (0.86 + 0.3 * tone), yaw, floor(size * tints.length),
        kind < 2 ? 0.66 + 0.42 * tone : 0.8 + 0.4 * tone, kind)
    }
    a = new Float32Array(out)
    this.margins.set(key, a)
    if (this.margins.size > 260) this.margins.delete(this.margins.keys().next().value)
    return a
  }
  update(eye) {
    const R = this.reach
    U.uGroveEye.value.set(eye.x, eye.y, eye.z, R.detail)
    if (this.last.distanceTo(eye) > 11) {
      this.last.copy(eye)
      for (const p of [...this.bark, ...this.leaf, ...this.far]) p.clear()
      const n = Math.ceil(R.sparse / CHUNK),
        ci = floor(eye.x / CHUNK),
        cj = floor(eye.z / CHUNK)
      let built = 0
      for (let ring = 0; ring <= n; ring++)
        for (let j = -ring; j <= ring; j++)
          for (let i = -ring; i <= ring; i += abs(j) === ring ? 1 : max(1, 2 * ring)) {
            const a = ci + i,
              b = cj + j
            if (abs((a + 0.5) * CHUNK) > HX || abs((b + 0.5) * CHUNK) > HZ) continue
            const key = a * 4096 + b
            // Plant the far rings over several updates.
            if (ring > 4 && !this.trees.has(key) && ++built > 130) {
              this.last.x = 1e9
              continue
            }
            for (const [t, o] of this.grove(a, b).entries())
              for (let k = 0; k < o.length; k += 9) {
                const d = hypot(o[k] - eye.x, o[k + 2] - eye.z),
                  low = o[k + 8] > 0
                if (d > (low ? R.bushes : R.sparse)) continue
                if (d > R.trees && (k / 9) % 3) continue
                this.far[t].put(o, k)
                if (d < R.detail + 13) {
                  this.leaf[t].put(o, k)
                  if (!low) this.bark[t].put(o, k)
                }
              }
          }
      for (const p of [...this.bark, ...this.leaf, ...this.far]) p.flush()
    }
    if (this.lastLow.distanceTo(eye) > 4) {
      this.lastLow.copy(eye)
      for (const p of [...this.low,...this.extras]) p.clear()
      const n = Math.ceil((R.grass * 1.7) / GRASS),
        ci = floor(eye.x / GRASS),
        cj = floor(eye.z / GRASS)
      if (R.grass)
        for (let j = -n; j <= n; j++)
          for (let i = -n; i <= n; i++) {
            const o = this.sod(ci + i, cj + j)
            for (let k = 0; k < o.length; k += 9) {
              const d = hypot(o[k] - eye.x, o[k + 2] - eye.z),
                kind = o[k + 8]
              if (kind>=7) {
                const limit=R.grass*(kind===7?.78:kind===8?1.03:1.3)
                if(d<limit && abs(eye.y-o[k+1])<limit+6 && (d<limit*.73 || k%2===0))
                  this.extras[kind-7].put(o,k)
                continue
              }
              if (d > (kind < 2 ? R.grass : R.grass * 1.7)) continue
              // Thin the outer ring so it does not end in a hard line.
              if (kind < 2 && d > R.grass * 0.6 && (k / 9) % 2) continue
              this.low[kind].put(o, k)
            }
          }
      for (const p of this.edge) p.clear()
      const far = R.grass * 0.72, m = Math.ceil(far / GRASS)
      if (R.grass)
        for (let j = -m; j <= m; j++)
          for (let i = -m; i <= m; i++) {
            const o = this.margin(ci + i, cj + j)
            for (let k = 0; k < o.length; k += 9) {
              const d = hypot(o[k] - eye.x, o[k + 2] - eye.z), stone = o[k + 8] > 1
              if (d > far * (stone ? 1.5 : 1) || abs(eye.y - o[k + 1]) > far + 6) continue
              if (!stone && d > far * 0.55 && (k / 9) % 2) continue
              this.edge[o[k + 8]].put(o, k)
            }
          }
      for (const p of [...this.low,...this.extras,...this.edge]) p.flush()
    }
  }
}
