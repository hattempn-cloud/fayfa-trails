import * as T from 'three'
import { V, C, cos, sin, hypot, TAU, PI, min, max, abs, floor } from '../core.mjs'
import { earth } from './shade.mjs'
// Small construction kit. Every vertex stores a finish and metric texture
// coordinates, so a whole street of parts is drawn with one material.
export const K = {
  rubble: 0,
  mud: 1,
  wood: 2,
  flags: 3,
  frieze: 4,
  glow: 5,
  plaster: 6,
  iron: 7,
  goods: 8,
  cloth: 9,
  sign: 10,
  weave: 11,
  leaf: 12,
  bark: 13,
}
const vertexHead = 'attribute vec3 aFinish;attribute vec3 color;varying vec3 vFinish;varying vec3 vPaint;\n'
const head = `
varying vec3 vFinish;varying vec3 vPaint;
uniform sampler2D uSigns;
vec2 cellPoint(vec2 c){return fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453);}
// Irregular flags: distance to the nearest joint, and a tone for each stone.
vec2 flags(vec2 p){
 vec2 n=floor(p),f=fract(p),mg=vec2(0.),mr=vec2(0.);float md=8.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j));vec2 r=g+.12+.76*cellPoint(n+g)-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 float e=8.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=mg+vec2(float(i),float(j));vec2 r=g+.12+.76*cellPoint(n+g)-f;vec2 q=r-mr;if(dot(q,q)>.0001)e=min(e,dot(.5*(mr+r),normalize(q)));}
 return vec2(e,cellPoint(n+mg+7.).x);
}
`
const color = `
 float kind=floor(vFinish.z+.5);vec2 st=vFinish.xy;
 float away=length(cameraPosition-vW);
 vec4 a0=texture2D(uNoise,st*.037+vW.xz*.003),a1=texture2D(uNoise,st*vec2(.31,.057));
 vec3 tone=vPaint;float shine=0.;vec3 emit=vec3(0.);float dent=1.;
 if(kind<.5){
  vec3 s=mix(vec3(.2),texture2D(uStone,st*.47).rgb,.72)/vec3(.236,.194,.15);
  float n=texture2D(uStoneN,st*.47).z*1.06;
  tone*=s*mix(1.,n*n,.8)*(.76+.46*a0.a);
 }else if(kind<1.5){
  vec3 s=texture2D(uStucco,st*.4).rgb/vec3(.2747,.2261,.156);
  tone*=mix(vec3(1.),s,.75)*(.84+.3*a0.r);
  // Thin whitewashed courses, laid by hand.
  float line=abs(fract((st.y+.02*(a1.r-.5))/.62)-.5)*.62,w=max(fwidth(st.y),.004);
  tone=mix(tone,vec3(.52,.5,.46),(1.-smoothstep(.022,.022+w,line))*(.7+.3*a1.a)*(1.-smoothstep(30.,90.,away)*.6));
 }else if(kind<2.5){
  float plank=floor(st.x/.16),seam=abs(fract(st.x/.16)-.5);
  float grain=texture2D(uNoise,vec2(st.x*1.3+plank*.37,st.y*.09)).a;
  tone*=(.55+.85*grain)*(.86+.28*fract(plank*.618));
  float w=fwidth(st.x/.16);
  tone*=1.-.55*smoothstep(.47-w,.49,seam)*(1.-smoothstep(.3,.9,w));
  // Sun-bleached and stained timber instead of one saturated orange.
  tone=mix(vec3(dot(tone,vec3(.3,.59,.11))),tone,.72+.16*a1.r)*(.84+.3*a0.a);
 }else if(kind<3.5){
  vec2 q=vW.xz*1.5+.18*(texture2D(uNoise,vW.xz*.11).rg-.5);
  vec2 f=flags(q);float w=fwidth(q.x)+fwidth(q.y);
  float joint=(1.-smoothstep(.012,.03+w,f.x))*.045/(.045+w);
  vec3 s=texture2D(uConcrete,vW.xz*.4).rgb/vec3(.179,.172,.126);
  s=mix(vec3(.87,.91,.92),s,.26);
  vec4 z=texture2D(uNoise,vW.xz*.23);
  tone*=mix(vec3(.7,.69,.67),vec3(1.05,.98,.9),f.y)*(.62+.5*z.a)*s;
  tone=mix(tone,vec3(.075,.068,.05),joint*.72);
  dent=1.-.3*joint;shine=.35*(1.-joint);
 }else if(kind<4.5){
  float u=fract(st.x/.34),v=st.y;
  float w=fwidth(st.x/.34);
  float tri=smoothstep(-w,w,(1.-v)-abs(u-.5)*2.);
  tone=mix(vec3(.05,.047,.045),vec3(.6,.585,.55),tri)*(.8+.35*a0.a);
 }else if(kind<5.5){
  emit=tone*(uNight*7.+uDusk*2.2+.16);tone*=.7;
 }else if(kind<6.5){
  vec3 s=texture2D(uStucco,st*.27).rgb/vec3(.2747,.2261,.156);
  tone*=mix(vec3(1.),s,.4)*(.86+.24*a0.a);
 }else if(kind<7.5){tone*=.7+.5*a1.a;shine=.6;}
 else if(kind<8.5){tone*=.75+.5*a1.r;shine=.12;}
 else if(kind<9.5){tone*=.7+.3*step(.5,fract(st.x*4.))+.2*a1.a;}
 else if(kind<10.5){vec4 s=texture2D(uSigns,st);tone=s.rgb;}
 else if(kind<11.5){
  // Open basket weave around a warm lamp.
  vec2 q=st*vec2(34.,26.);float h=.5+.5*sin(q.x)*sin(q.y);
  tone*=.55+.6*h;emit=tone*(1.05-h)*(uNight*9.+uDusk*2.6);
 }else if(kind<12.5){tone*=.6+.8*a1.r;}
 else {
  vec2 uv=st*vec2(1.75,.22)+.04*a1.rg;
  vec4 fibres=texture2D(uNoise,uv);
  float seam=abs(fibres.a-.49);
  float crease=1.-smoothstep(.014,.065+fwidth(seam),seam);
  float textureL=dot(texture2D(uRock,uv*.36).rgb,vec3(3.2,7.1,1.8));
  tone*=mix(.8,1.12,smoothstep(.18,.79,fibres.r))*(.83+.34*a1.a);
  tone*=mix(.74,1.36,smoothstep(.18,1.92,textureL))*(1.-.24*crease);
 }
 diffuseColor.rgb=tone*dent;
`
const light = `
 if(shine>0.){
  vec3 nk=normalize(normal*mat3(viewMatrix)),ek=normalize(vW-cameraPosition),rk=reflect(ek,nk);
  float fk=pow(1.-max(0.,dot(-ek,nk)),4.);
  vec3 sk=skyTint(vec3(rk.x,abs(rk.y),rk.z));
  sk=mix(vec3(dot(sk,vec3(.3,.59,.11))),sk,.4);
  outgoingLight+=sk*shine*(.02+.16*fk)*(1.+1.6*uRain);
 }
 outgoingLight+=emit;
`
export function kitMaterial(signs) {
  return earth(
    'kit',
    {
      vertexHead,
      vertex: 'vFinish=aFinish;vPaint=color;',
      head,
      color,
      light,
      metal: 'shine*.4',
    },
    { side: T.DoubleSide, vertexColors: false },
    { uSigns: { value: signs } }
  )
}
const col = (c) => (c?.isColor ? c : C(c))
export class Kit {
  constructor() {
    this.p = []
    this.n = []
    this.c = []
    this.f = []
    this.i = []
    this.at = new T.Matrix4()
    this.q = V()
    this.m = V()
  }
  // Local frame of the parts that follow: origin and heading.
  frame(x = 0, y = 0, z = 0, yaw = 0) {
    this.at.makeRotationY(yaw).setPosition(x, y, z)
    this.yaw = yaw
    return this
  }
  v(x, y, z, nx, ny, nz, c, u, v, kind) {
    const q = this.q.set(x, y, z).applyMatrix4(this.at),
      m = this.m.set(nx, ny, nz).transformDirection(this.at)
    this.p.push(q.x, q.y, q.z)
    this.n.push(m.x, m.y, m.z)
    this.c.push(c.r, c.g, c.b)
    this.f.push(u, v, kind)
    return this.p.length / 3 - 1
  }
  // Four corners in order, with metric texture coordinates.
  quad(a, b, c, d, paint, kind, uv = null) {
    const e = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      g = V(d[0] - a[0], d[1] - a[1], d[2] - a[2]),
      n = V().crossVectors(e, g).normalize(),
      l = e.length(),
      h = g.length(),
      t = uv ?? [
        [0, 0],
        [l, 0],
        [l, h],
        [0, h],
      ]
    paint = col(paint)
    const k = [a, b, c, d].map((p, i) => this.v(...p, n.x, n.y, n.z, paint, ...t[i], kind))
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3])
  }
  box(x, y, z, w, h, d, paint, kind, { yaw = 0, skip = '', s = 0 } = {}) {
    paint = col(paint)
    const c = cos(yaw),
      si = sin(yaw),
      P = (a, b, e) => [
        x + c * a * w * 0.5 + si * e * d * 0.5,
        y + b * h,
        z - si * a * w * 0.5 + c * e * d * 0.5,
      ]
    const face = (a, b, cc, dd, nx, ny, nz, u0, v0, u, v) => {
      const N = [c * nx + si * nz, ny, -si * nx + c * nz]
      // Boards run along the longer side, so beams are not cut into blocks.
      const t = kind === K.wood && u > v ? (p, q) => [v0 + q, u0 + p] : (p, q) => [u0 + p, v0 + q]
      const k = [
        this.v(...a, ...N, paint, ...t(0, 0), kind),
        this.v(...b, ...N, paint, ...t(u, 0), kind),
        this.v(...cc, ...N, paint, ...t(u, v), kind),
        this.v(...dd, ...N, paint, ...t(0, v), kind),
      ]
      this.i.push(k[0], k[1], k[2], k[0], k[2], k[3])
    }
    if (!skip.includes('f')) face(P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), 0, 0, 1, s, y, w, h)
    if (!skip.includes('b')) face(P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1), 0, 0, -1, s, y, w, h)
    if (!skip.includes('r')) face(P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), 1, 0, 0, s + w, y, d, h)
    if (!skip.includes('l'))
      face(P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), -1, 0, 0, s + w, y, d, h)
    if (!skip.includes('t')) face(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), 0, 1, 0, s, 0, w, d)
    if (skip.includes('u')) face(P(-1, 0, -1), P(1, 0, -1), P(1, 0, 1), P(-1, 0, 1), 0, -1, 0, s, 0, w, d)
  }
  // Tapered tube through a list of points with radii.
  tube(points, paint, kind, sides = 8, squash = 1) {
    paint = col(paint)
    let run = 0
    const up = V(),
      dir = V(),
      a = V(),
      b = V()
    const first = this.p.length / 3
    for (let k = 0; k < points.length; k++) {
      const [x, y, z, r] = points[k],
        q = points[max(0, k - 1)],
        t = points[min(points.length - 1, k + 1)]
      dir.set(t[0] - q[0], t[1] - q[1], t[2] - q[2]).normalize()
      up.set(0, 1, 0)
      if (abs(dir.y) > 0.92) up.set(1, 0, 0)
      a.crossVectors(dir, up).normalize()
      b.crossVectors(a, dir)
      if (k) run += hypot(x - q[0], y - q[1], z - q[2])
      for (let s = 0; s <= sides; s++) {
        const g = (s / sides) * TAU,
          u = cos(g),
          v = sin(g) * squash
        const nx = a.x * u + b.x * v,
          ny = a.y * u + b.y * v,
          nz = a.z * u + b.z * v
        const id = this.v(
          x + nx * r,
          y + ny * r,
          z + nz * r,
          nx,
          ny,
          nz,
          paint,
          (s / sides) * TAU * r,
          run,
          kind
        )
        if (k && s) {
          const p = id - sides - 1
          this.i.push(p - 1, p, id, p - 1, id, id - 1)
        }
      }
    }
    return first
  }
  rod(a, b, r, paint, kind, sides = 6, r2 = r) {
    this.tube(
      [
        [...a, r],
        [...b, r2],
      ],
      paint,
      kind,
      sides
    )
  }
  // Surface of revolution: rows of [radius, height].
  lathe(x, y, z, rows, paint, kind, sides = 12) {
    paint = col(paint)
    const f = this.p.length / 3
    for (let k = 0; k < rows.length; k++) {
      const [r, h] = rows[k],
        p = rows[max(0, k - 1)],
        q = rows[min(rows.length - 1, k + 1)],
        dr = q[0] - p[0],
        dh = q[1] - p[1],
        l = hypot(dr, dh) || 1
      for (let s = 0; s <= sides; s++) {
        const g = (s / sides) * TAU
        const id = this.v(
          x + cos(g) * r,
          y + h,
          z + sin(g) * r,
          (cos(g) * dh) / l,
          -dr / l,
          (sin(g) * dh) / l,
          paint,
          s / sides,
          h,
          kind
        )
        if (k && s) {
          const o = id - sides - 1
          this.i.push(o - 1, id, o, o - 1, id - 1, id)
        }
      }
    }
    return f
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.setAttribute('aFinish', new T.Float32BufferAttribute(this.f, 3))
    g.setIndex(this.i)
    return g
  }
  mesh(material, shadows = true) {
    const m = new T.Mesh(this.geometry(), material)
    m.castShadow = shadows
    m.receiveShadow = true
    return m
  }
}
