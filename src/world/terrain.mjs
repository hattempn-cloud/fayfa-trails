import * as T from 'three'
import { min, max, abs, floor, clamp, hypot, sqrt, smooth } from '../core.mjs'
import { maps } from '../materials.mjs'
import { earth, U } from './shade.mjs'
import { CELL, HX, HZ, W, H, SOFT, SW, SH, RISE, FACE, WARP, bilinear } from './ground.mjs'
// Continuous level of detail over 33 km. Every patch is one instance of the
// same small grid; the vertex stage reads measured heights and slides odd
// vertices onto the coarser grid before the neighbouring level takes over.
const ROOT = 11,
  SIZE = 16 * 2 ** ROOT,
  MINI = 64
const uni = (value) => ({ value })

export function heightTexture(h, w, rows, lo, unit) {
  const data = new Uint16Array(h.length)
  for (let i = 0; i < h.length; i++) data[i] = clamp((h[i] - lo) / unit + 0.5, 0, 65535)
  const t = new T.DataTexture(data, w, rows, T.RedIntegerFormat, T.UnsignedShortType)
  t.internalFormat = 'R16UI'
  t.minFilter = t.magFilter = T.NearestFilter
  t.unpackAlignment = 2
  t.needsUpdate = true
  return t
}
function normalTexture(h, w, rows, cell, skip = 1) {
  const tw = floor((w - 1) / skip) + 1,
    th = floor((rows - 1) / skip) + 1,
    data = new Uint8Array(tw * th * 2)
  for (let j = 0, o = 0; j < th; j++) {
    const b = j * skip,
      up = max(0, b - 1) * w,
      down = min(rows - 1, b + 1) * w
    for (let i = 0; i < tw; i++, o += 2) {
      const a = i * skip,
        k = b * w
      const x = h[k + max(0, a - 1)] - h[k + min(w - 1, a + 1)],
        z = h[up + a] - h[down + a],
        l = sqrt(x * x + z * z + 4 * cell * cell)
      data[o] = 127.5 + (127 * x) / l
      data[o + 1] = 127.5 + (127 * z) / l
    }
  }
  const t = new T.DataTexture(data, tw, th, T.RGFormat, T.UnsignedByteType)
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.unpackAlignment = 1
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}
export function bytesTexture(data, w, h, { srgb = false, mips = true } = {}) {
  const t = new T.DataTexture(data, w, h, T.RGBAFormat, T.UnsignedByteType)
  t.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = mips
  t.anisotropy = 4
  if (srgb) t.colorSpace = T.SRGBColorSpace
  t.needsUpdate = true
  return t
}

const heightCode = `
uniform highp usampler2D uCore;
uniform highp usampler2D uOuter;
uniform vec4 uCoreGrid; // half x, half z, cell, unit
uniform vec4 uOuterGrid;
uniform float uFloor;
float grid(highp usampler2D map,vec2 p,vec4 g,ivec2 top,out vec2 slope){
 vec2 u=clamp((p+g.xy)/g.z,vec2(0.),vec2(top)-.001);
 ivec2 i=ivec2(u);vec2 f=u-vec2(i);
 float a=float(texelFetch(map,i,0).r),b=float(texelFetch(map,i+ivec2(1,0),0).r);
 float c=float(texelFetch(map,i+ivec2(0,1),0).r),d=float(texelFetch(map,i+ivec2(1,1),0).r);
 slope=vec2(mix(b-a,d-c,f.y),mix(c-a,d-b,f.x))*g.w/g.z;
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y)*g.w+uFloor;
}
float relief(vec2 p,out vec2 slope){
 float result=0.;
 if(abs(p.x)<uCoreGrid.x&&abs(p.y)<uCoreGrid.y)result=grid(uCore,p,uCoreGrid,ivec2(${W - 1},${H - 1}),slope);
 else result=grid(uOuter,p,uOuterGrid,ivec2(600,600),slope);
 return result;
}
float relief(vec2 p){vec2 s;return relief(p,s);}
`
const softCode = `
uniform sampler2D uSoft;
const vec2 softSpan=vec2(${SW}.,${SH}.);
vec2 softUv(vec2 p){return ((p+vec2(${HX}.,${HZ}.))/${SOFT}.+.5)/softSpan;}
float inCore(vec2 p){return step(abs(p.x),${HX - 2}.)*step(abs(p.y),${HZ - 2}.);}
`
export const stepCode = `
float benchStep(float p){
 float f=fract(p);
 return ${RISE.toFixed(2)}*(smoothstep(${(1 - FACE).toFixed(3)},1.,f)-f+.42);
}
`
const vertexHead =
  heightCode +
  softCode +
  stepCode +
  `
attribute vec4 aPatch;
uniform vec3 uEye;
uniform vec2 uLod; // cells along a patch, range of level zero
varying float vPhase;
varying float vFar;
varying float vBuilt;
`
// `position` holds the unit grid. Level zero patches are eight metres wide.
const normalVertex = `
 float level=aPatch.w,extent=aPatch.z;
 vec2 spot=aPatch.xy+position.xz*extent;
 float ground=relief(spot);
 float away=distance(uEye,vec3(spot.x,ground,spot.y));
 float range=uLod.y*exp2(level);
 float morph=level>${ROOT - 0.5}?0.:clamp((away/range-.68)/.28,0.,1.);
 vec2 odd=fract(position.xz*uLod.x*.5)*2./uLod.x;
 spot-=odd*extent*morph;
 vec2 slope;
 ground=relief(spot,slope);
 vFar=away;
 vPhase=0.;
 vBuilt=0.;
 // Only build the walls where the grid has enough points per bench.
 float points=${RISE.toFixed(2)}/max(.05,length(slope))/(8./uLod.x*max(1.,away/(uLod.y*.72)));
 float need=smoothstep(uLod.y*.35,uLod.y*.8,away);
 float bench=smoothstep(mix(2.3,4.2,need),mix(4.4,7.,need),points)*(1.-smoothstep(uLod.y*3.,uLod.y*5.5,away));
 if(inCore(spot)>.5){
  vec4 soft=textureLod(uSoft,softUv(spot),0.);
  float phase=(ground+soft.a*${WARP}.)/${RISE.toFixed(2)};
  if(soft.r>.01&&bench>0.){
   // Slide vertices along the fall line onto the lip and foot of each wall.
   float g=max(.02,length(slope)),f=fract(phase);
   float reach=min(.95,.34*max(1.,away/(uLod.y*.75)));
   float lip=(1.-f),foot=(${(1 - FACE).toFixed(3)}-f),low=-f;
   float to=abs(foot)<abs(lip)?foot:lip;
   if(abs(low)<abs(to))to=low;
   float run=to*${RISE.toFixed(2)}/g;
   if(abs(run)<reach){
    spot+=slope/g*run*soft.r;
    ground=relief(spot);
    soft=textureLod(uSoft,softUv(spot),0.);
    phase=(ground+soft.a*${WARP}.)/${RISE.toFixed(2)};
   }
   ground+=soft.r*benchStep(phase)*bench;
   vBuilt=soft.r*bench;
  }
  vPhase=phase;
 }
 objectNormal=vec3(0.,1.,0.);
`
const vertex = `transformed=vec3(spot.x,ground,spot.y);`
const head =
  softCode +
  `
varying float vPhase;
varying float vFar;
varying float vBuilt;
uniform sampler2D uCoreN;
uniform sampler2D uOuterN;
uniform sampler2D uCoreMap;
uniform sampler2D uOuterMap;
uniform float uCanopy;
float edgeOf(vec2 p){return smoothstep(2150.,2390.,max(abs(p.x),abs(p.y)*.9375));}
vec3 slopeNormal(vec2 p){
 vec2 n,m=texture2D(uOuterN,(p/60.+300.5)/601.).rg;
 if(inCore(p)>.5){
  vec2 size=vec2(textureSize(uCoreN,0));
  n=texture2D(uCoreN,((p/vec2(${2 * HX}.,${2 * HZ}.)+.5)*(size-1.)+.5)/size).rg;
 }
 else n=m;
 // Both surveys blend along the seam of the detailed area.
 n=mix(n,m,edgeOf(p))*2.007874-1.;
 return vec3(n.x,sqrt(max(.02,1.-dot(n,n))),n.y);
}
float hash1(float n){return fract(sin(n*127.1)*4375.85);}
`
const color = `
 float core=inCore(vW.xz);
 vec3 base=slopeNormal(vW.xz);
 vec4 soft=core*texture2D(uSoft,softUv(vW.xz));
 // Satellite colour, corrected for the greener part of the year.
 vec3 macro=core>.5?texture2D(uCoreMap,vW.xz/5520.+.5).rgb:texture2D(uOuterMap,vW.xz/36000.+.5).rgb;
 float rim=edgeOf(vW.xz);
 if(core>.5&&rim>0.)macro=mix(macro,texture2D(uOuterMap,vW.xz/36000.+.5).rgb,rim);
 float lum=dot(macro,vec3(.3,.6,.1));
 vec4 n0=texture2D(uNoise,vW.xz*.0011),n1=texture2D(uNoise,vW.xz*.0113+n0.ra*.05),n2=texture2D(uNoise,vW.xz*.127);
 float lush=mix(soft.b,smoothstep(.0,.03,macro.g-macro.r*.93)*.6,core>.5?rim:1.);
 lush=clamp(lush*1.15+(n1.r-.5)*.5,0.,1.);
 vec3 green=mix(vec3(.052,.066,.028),vec3(.016,.043,.016),lush)*(.55+lum*4.7);
 vec3 tint=mix(macro*vec3(.49,.73,.69),green,.58+.35*lush);
 // Alternating irrigated terraces, cooler pasture and the weathered slopes.
 float stand=smoothstep(.29,.73,n1.r*.58+n1.a*.24+n0.g*.18+.1*lush);
 tint*=mix(vec3(.76,.85,.74),vec3(1.14,1.04,.83),stand);
 float slope=1.-base.y;
 float close=1.-smoothstep(38.,150.,vFar),mid=1.-smoothstep(180.,620.,vFar);
 float bench=soft.r;
 // One riser each ${RISE} m. Beyond the resolution of the screen the wall
 // fades to its average, so distant hills keep a fine contour pattern.
 float wide=max(.0001,fwidth(vPhase));
 float f=fract(vPhase);
 float wall=smoothstep(${(1 - FACE - 0.012).toFixed(3)}-wide*.5,${(1 - FACE).toFixed(3)}+wide*.5,f)-smoothstep(1.-wide*.7,1.,f)*step(.01,wide);
 float seen=1.-smoothstep(.32,.85,wide);
 wall=mix(${FACE.toFixed(3)},wall,seen)*smoothstep(.18,.5,bench);
 // Where the steps are modelled, the drawn face decides between stone and
 // field. The phase alone left bright triangles along the coarser lips.
 vec3 facet=cross(dFdx(vW),dFdy(vW));
 float upright=abs(facet.y)/max(1.e-9,length(facet));
 float built=smoothstep(.55,.9,vBuilt)*seen;
 wall=mix(wall,(1.-smoothstep(.60,.83,upright))*smoothstep(.18,.5,bench),built);
 float lipShade=(1.-smoothstep(0.,.16+wide,f))*seen*bench;
 // Patches of overgrowth interrupt long contour lines without moving the surface.
 float overgrown=smoothstep(.40,.60,n1.a*.36+n1.r*.23+n0.g*.29+n2.g*.12+.08*(lush-.5)+.22*(n0.a-.5));
 float broken=overgrown*smoothstep(26.,132.,vFar);
 wall*=1.-.76*broken;
 lipShade*=1.-.82*broken;
 vec2 fall=normalize(base.xz+vec2(1.e-5));
 float plot=mix(.46,hash1(floor(vPhase)),seen);
 // Fields: tilled earth, dry stubble or green crop, changing between benches.
 vec3 soil=vec3(.083,.056,.036)*(.7+.6*n1.a);
 float tilled=smoothstep(.62,.7,plot+(n1.g-.5)*.5)*bench*(1.-lush*.62);
 vec3 field=mix(tint*mix(vec3(1.18,1.02,.81),vec3(.70,.92,.83),smoothstep(.22,.71,plot+.26*stand)),soil,tilled*.56);
 float rows=sin(6.283185*(vPhase*3.+(n1.g-.5)*.18));
 field*=1.+rows*.09*(1.-smoothstep(.015,.14,wide))*stand;
 vec3 rockTint=mix(vec3(.085,.067,.05),vec3(.118,.105,.09),n1.a);
 float bare=smoothstep(.34,.56,slope+(n1.r-.5)*.34-lush*.17)*(1.-bench*.85);
 bare=max(bare,.60*smoothstep(.14,.41,slope+.23*(n2.r-.5))*smoothstep(.49,.67,n1.g*.6+n0.a*.4-lush*.1)*(1.-.7*bench));
 float worn=soft.g;
 vec3 wildTint=mix(tint,rockTint*(.7+lum*4.),bare);
 vec3 ground=mix(wildTint,field,bench*(1.-.64*broken));
 ground*=mix(vec3(1.08,1.,.9),vec3(.52,.68,.61),broken);
 ground=mix(ground,soil*1.25,worn*.55*(1.-bare));
 vec3 stoneTint=mix(vec3(.215,.182,.138),vec3(.135,.122,.1),n1.g)*(.8+.4*plot);
 float growth=smoothstep(.42,.66,n1.a*.6+n2.r*.4+lush*.18);
 vec3 wallTint=mix(stoneTint,tint*.8,growth*.62);
 // Crowns too distant to model become dark, irregular cover.
 float wood=mix(core*texture2D(uWorldShade,vW.xz/uWorldSize+.5).a,smoothstep(.12,.5,lush)*.6,core>.5?rim:1.);
 vec4 crowns=texture2D(uNoise,vW.xz*.031+n0.ar*.3);
 float canopy=(1.-smoothstep(.5,.62,crowns.r*.5+n2.a*.5+.13-wood*.34))*smoothstep(.04,.25,wood)*smoothstep(uCanopy*.55,uCanopy,vFar);
 float fringe=canopy*(.72+.28*mid);
 ground=mix(ground,vec3(.0125,.022,.0085)*(.55+1.3*n2.r),fringe*.9);
 wallTint=mix(wallTint,vec3(.0125,.022,.0085),fringe*.8);
 vec3 bump=vec3(0.);
 float hollow=1.;
 if(mid>.002){
  vec3 turf=texture2D(uGroundCover,vW.xz*.31+n1.rg*.2).rgb/vec3(.15,.178,.07);
  vec3 turf2=texture2D(uGroundCover,vW.zx*.083+n0.rg).rgb/vec3(.15,.178,.07);
  // A map projected from above smears down the cuttings beside the road.
  float drape=smoothstep(.12,.34,slope)*(1.-.9*bench);
#ifdef FINE
  if(drape>.01){
   vec2 lean=abs(base.xz)/max(.02,abs(base.x)+abs(base.z));
   vec3 side=texture2D(uGroundCover,vW.zy*.31+n1.rg*.2).rgb*lean.x+texture2D(uGroundCover,vW.xy*.31+n1.rg*.2).rgb*lean.y;
   vec3 side2=texture2D(uGroundCover,vW.yz*.083+n0.rg).rgb*lean.x+texture2D(uGroundCover,vW.yx*.083+n0.rg).rgb*lean.y;
   turf=mix(turf,side/vec3(.15,.178,.07),drape);
   turf2=mix(turf2,side2/vec3(.15,.178,.07),drape);
  }
#endif
  float blades=dot(turf,vec3(.3,.5,.2)),tufts=dot(turf2,vec3(.3,.5,.2));
  vec3 grit=texture2D(uGutter,vW.xz*.42).rgb/vec3(.084,.056,.038);
  float cover=mix(.78,.2,max(tilled,worn*.7));
  float detail=mix(dot(grit,vec3(.33)),mix(tufts,blades,.35+.35*close),cover);
  ground*=mix(1.,detail,mid*.86);
#ifdef FINE
  if(bare>.02||slope>.4){
   vec3 cliff=blendAxes(uRock,vW*vec3(.13,.16,.13),base)/vec3(.097,.069,.0437);
   ground=mix(ground,rockTint*(.55+.55*cliff)*(.8+.4*n2.r),bare*mid);
  }
#endif
  // Dry stone facing, laid along the contour.
  float along=dot(vW.xz,vec2(-fall.y,fall.x));
  vec2 course=vec2(abs(fall.x)>.7071?vW.z:vW.x,vW.y)*vec2(.38,.44)+vec2(n0.r*3.,floor(vPhase)*.37);
  vec3 blocks=texture2D(uStone,course).rgb/vec3(.249,.191,.13);
  // Share the masonry normal and albedo instead of allocating a 17th sampler.
  vec3 mossy=blocks*mix(vec3(.74,.77,.64),vec3(.41,.67,.36),smoothstep(.32,.74,n2.a+lush*.11));
  float open=mix(1.,texture2D(uStoneN,course).z*1.06,close);
  wallTint*=mix(vec3(1.),mix(blocks,mossy,smoothstep(.35,.7,n1.r))*open*1.15,mid);
  hollow=mix(1.,.78+.3*smoothstep(${(1 - FACE).toFixed(3)},1.,f),wall*mid);
#ifdef FINE
  if(close>.01){
   vec3 nb=texture2D(uStoneN,course).xyz*2.-1.;
   vec3 leaf=texture2D(uGroundCoverN,vW.xz*.31+n1.rg*.2).xyz*2.-1.;
   vec3 wallBump=vec3(-fall.y,0.,fall.x)*nb.x+vec3(0.,nb.y,0.);
   bump=mix(vec3(leaf.x,0.,leaf.y)*.62*cover*(1.-.75*drape),wallBump*1.15,wall)*close;
  }
#endif
 }
 // The drop below a lip hides the inner edge of the next field.
 ground*=1.-.46*lipShade*(1.-wall);
 ground*=mix(1.,.76+.45*n2.a,mid);
 diffuseColor.rgb=mix(ground,wallTint,wall)*hollow*(1.-uRain*.24);
 vec3 tread=normalize(mix(base,vec3(0.,1.,0.),bench*.86));
 vec3 face=normalize(vec3(fall.x,.24,fall.y));
 vec3 shaped=normalize(mix(tread,face,wall));
 shaped=normalize(mix(base,shaped,seen*smoothstep(.0,.3,bench)*(1.-.68*broken)));
 shaped=normalize(shaped+bump);
`
// Past the moving shadow map, buildings darken the ground through the grid.
export const houseShade = `
 reflectedLight.directDiffuse*=mix(1.,worldLight(vW).b,smoothstep(38.,56.,length(vW-uShadowOrigin)));
`
export class TerrainView {
  constructor(ground, images, { cells = 16, range = 50, fine = true } = {}) {
    this.ground = ground
    const outer = ground.pack.outer
    let lo = Infinity,
      hi = -Infinity
    for (const h of [ground.h, outer.h])
      for (let i = 0; i < h.length; i++) {
        if (h[i] < lo) lo = h[i]
        if (h[i] > hi) hi = h[i]
      }
    lo -= 1
    const unit = (hi + 1 - lo) / 65000
    this.uniforms = {
      uCore: uni(heightTexture(ground.h, W, H, lo, unit)),
      uOuter: uni(heightTexture(outer.h, outer.n, outer.n, lo, unit)),
      uCoreGrid: uni(new T.Vector4(HX, HZ, CELL, unit)),
      uOuterGrid: uni(new T.Vector4(outer.half, outer.half, outer.step, unit)),
      uFloor: uni(lo),
      uSoft: uni(bytesTexture(ground.soft, SW, SH)),
      uCoreN: uni(normalTexture(ground.h, W, H, CELL, fine ? 1 : 2)),
      uOuterN: uni(normalTexture(outer.h, outer.n, outer.n, outer.step)),
      uCoreMap: uni(images.core),
      uOuterMap: uni(images.outer),
      uCanopy: uni(500),
      uEye: uni(new T.Vector3()),
      uLod: uni(new T.Vector2(cells, range)),
    }
    U.uWorldSize.value.set(SW * SOFT, SH * SOFT)
    this.material = earth(
      'terrain',
      {
        defines: fine ? '#define FINE\n' : '',
        vertexHead,
        normalVertex,
        vertex,
        head,
        color,
        normal: 'normal=normalize(mat3(viewMatrix)*shaped);',
        shade: houseShade,
      },
      {},
      this.uniforms
    )
    const geo = new T.InstancedBufferGeometry(),
      P = [],
      I = []
    for (let j = 0; j <= cells; j++)
      for (let i = 0; i <= cells; i++) {
        P.push(i / cells, 0, j / cells)
        const k = j * (cells + 1) + i
        if (i && j) {
          const a = k - cells - 2,
            b = k - cells - 1,
            c = k - 1
          // Alternate the diagonal so ridges in either direction stay crisp.
          if ((i + j) & 1) I.push(a, c, b, b, c, k)
          else I.push(a, c, k, a, k, b)
        }
      }
    geo.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(P.length).fill(1), 3))
    geo.setIndex(I)
    this.capacity = 1600
    this.patches = new T.InstancedBufferAttribute(new Float32Array(this.capacity * 4), 4)
    this.patches.setUsage(T.DynamicDrawUsage)
    geo.setAttribute('aPatch', this.patches)
    this.mesh = new T.Mesh(geo, this.material)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.name = 'Terrain'
    this.range = range
    this.bounds()
    this.frustum = new T.Frustum()
    this.box = new T.Box3()
    this.m = new T.Matrix4()
  }
  // Lowest and highest ground in each cell of a 64 m grid, then halved.
  bounds() {
    const n = SIZE / MINI,
      g = this.ground,
      outer = g.pack.outer
    let lo = new Float32Array(n * n),
      hi = new Float32Array(n * n)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = i * MINI - SIZE / 2,
          z = j * MINI - SIZE / 2
        let a = Infinity,
          b = -Infinity
        const add = (y) => {
          if (y < a) a = y
          if (y > b) b = y
        }
        if (abs(x + 32) < HX + 40 && abs(z + 32) < HZ + 40)
          for (let v = 0; v <= MINI; v += 4)
            for (let u = 0; u <= MINI; u += 4) if (g.inside(x + u, z + v)) add(g.lattice(x + u, z + v))
        if (a === Infinity || abs(x + 32) > HX - 70 || abs(z + 32) > HZ - 70)
          for (let v = 0; v <= MINI; v += 32)
            for (let u = 0; u <= MINI; u += 32)
              add(bilinear(outer.h, outer.n, outer.n, outer.step, outer.half, outer.half, x + u, z + v))
        lo[j * n + i] = a - 6
        hi[j * n + i] = b + 6
      }
    this.tree = [{ n, lo, hi }]
    for (let m = n / 2; m >= 1; m /= 2) {
      const p = this.tree.at(-1),
        a = new Float32Array(m * m),
        b = new Float32Array(m * m)
      for (let j = 0; j < m; j++)
        for (let i = 0; i < m; i++) {
          const k = 2 * j * p.n + 2 * i
          a[j * m + i] = min(p.lo[k], p.lo[k + 1], p.lo[k + p.n], p.lo[k + p.n + 1])
          b[j * m + i] = max(p.hi[k], p.hi[k + 1], p.hi[k + p.n], p.hi[k + p.n + 1])
        }
      this.tree.push({ n: m, lo: a, hi: b })
    }
  }
  update(cam, all = false) {
    const eye = cam.position,
      f = this.frustum.setFromProjectionMatrix(
        this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      )
    this.uniforms.uEye.value.copy(eye)
    const out = this.patches.array,
      cap = this.capacity,
      box = this.box
    let count = 0
    const span = (x, z, size) => {
      const q = max(0, Math.log2(size / MINI)),
        t = this.tree[q],
        s = SIZE / t.n
      const k =
        clamp(floor((z + SIZE / 2) / s), 0, t.n - 1) * t.n + clamp(floor((x + SIZE / 2) / s), 0, t.n - 1)
      box.min.set(x, t.lo[k], z)
      box.max.set(x + size, t.hi[k], z + size)
    }
    const quad = (x, z, size, level) => {
      if (count >= cap) return
      const k = count++ * 4
      out[k] = x
      out[k + 1] = z
      out[k + 2] = size
      out[k + 3] = level
    }
    const visit = (level, x, z, size) => {
      span(x, z, size)
      const d = box.distanceToPoint(eye)
      if (level < ROOT && d > this.range * 2 ** level) return false
      if (!all && !f.intersectsBox(box)) return true
      const half = size / 2
      if (!level || d > this.range * 2 ** (level - 1)) {
        for (let q = 0; q < 4; q++) quad(x + (q & 1) * half, z + (q >> 1) * half, half, level)
        return true
      }
      for (let q = 0; q < 4; q++) {
        const a = x + (q & 1) * half,
          b = z + (q >> 1) * half
        if (!visit(level - 1, a, b, half)) quad(a, b, half, level)
      }
      return true
    }
    visit(ROOT, -SIZE / 2, -SIZE / 2, SIZE)
    this.count = this.mesh.geometry.instanceCount = count
    this.patches.clearUpdateRanges()
    this.patches.addUpdateRange(0, count * 4)
    this.patches.needsUpdate = true
  }
}

// Direct sunlight and sky opening over the core, recomputed when the sun
// moves. Red: sun, green: open sky, blue: shade cast by buildings.
export function lightField(ground, sun, solids = [], woods = null) {
  const step = 8,
    w = (2 * HX) / step + 1,
    h = (2 * HZ) / step + 1,
    low = new Float32Array(w * h)
  let top = 0
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const y = ground.h[((j * step) / CELL) * W + (i * step) / CELL]
      low[j * w + i] = y
      if (y > top) top = y
    }
  const at = (x, z) =>
    x > -HX && x < HX && z > -HZ && z < HZ ? bilinear(low, w, h, step, HX, HZ, x, z) : ground.far(x, z)
  const run = hypot(sun.x, sun.z) || 1e-3,
    dx = sun.x / run,
    dz = sun.z / run,
    rise = sun.y / run
  const lit = new Float32Array(w * h),
    sky = new Float32Array(w * h)
  // Broad blur for the open sky estimate.
  const wideBlur = (src, r) => {
    const a = new Float32Array(src.length),
      b = new Float32Array(src.length)
    for (let j = 0; j < h; j++) {
      let s = 0
      for (let i = -r; i <= r; i++) s += src[j * w + clamp(i, 0, w - 1)]
      for (let i = 0; i < w; i++) {
        a[j * w + i] = s / (2 * r + 1)
        s += src[j * w + min(w - 1, i + r + 1)] - src[j * w + max(0, i - r)]
      }
    }
    for (let i = 0; i < w; i++) {
      let s = 0
      for (let j = -r; j <= r; j++) s += a[clamp(j, 0, h - 1) * w + i]
      for (let j = 0; j < h; j++) {
        b[j * w + i] = s / (2 * r + 1)
        s += a[min(h - 1, j + r + 1) * w + i] - a[max(0, j - r) * w + i]
      }
    }
    return b
  }
  const near = wideBlur(low, 5),
    wide = wideBlur(low, 26)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i,
        y0 = low[k] + 1.5,
        x = i * step - HX,
        z = j * step - HZ
      let open = 1
      for (let d = 14; ; d *= 1.17) {
        const y = y0 + d * rise
        if (y > top || d > 4200) break
        const gap = (y - at(x + dx * d, z + dz * d)) / d
        if (gap < open) open = gap
        if (open < -0.03) break
      }
      lit[k] = smooth(-0.022, 0.03, open)
      sky[k] = clamp(1 - max(0, near[k] - low[k]) * 0.035 - max(0, wide[k] - low[k]) * 0.0042, 0.25, 1)
    }
  const data = new Uint8Array(SW * SH * 4)
  for (let j = 0, k = 0; j < SH; j++)
    for (let i = 0; i < SW; i++, k += 4) {
      const x = i * SOFT - HX,
        z = j * SOFT - HZ
      data[k] = 255 * bilinear(lit, w, h, step, HX, HZ, x, z)
      let open = bilinear(sky, w, h, step, HX, HZ, x, z)
      if (woods) open *= 1 - 0.3 * woods(x, z)
      data[k + 1] = 255 * open
      data[k + 2] = 255
      data[k + 3] = woods ? 255 * woods(x, z) : 0
    }
  // Long shadows of houses, only needed outside the moving shadow map.
  const reach = min(6, 1 / max(0.05, rise))
  for (const s of solids) {
    const len = min(70, s.h * reach),
      y0 = s.y + s.h
    for (let d = 0; d <= len; d += SOFT * 0.7) {
      const x = s.x - dx * d,
        z = s.z - dz * d,
        r = s.r
      if (d > s.r && y0 - d * rise < ground.lattice(clamp(x, -HX, HX), clamp(z, -HZ, HZ))) break
      const i0 = Math.ceil((x - r + HX) / SOFT),
        i1 = floor((x + r + HX) / SOFT),
        j0 = Math.ceil((z - r + HZ) / SOFT),
        j1 = floor((z + r + HZ) / SOFT)
      for (let j = max(0, j0); j <= min(SH - 1, j1); j++)
        for (let i = max(0, i0); i <= min(SW - 1, i1); i++) {
          const q = hypot(i * SOFT - HX - x, j * SOFT - HZ - z) / r,
            k = (j * SW + i) * 4 + 2
          data[k] = min(data[k], 255 * smooth(0.45, 1.05, q))
        }
    }
  }
  return data
}
