import * as T from 'three'
import { V, C, max, min, abs, floor, cos, sin, PI, TAU, rng, clamp, mix, hypot } from '../core.mjs'
import { earth } from './shade.mjs'
import { Footprints } from './footprints.mjs'
import { parkFor } from './parks.mjs'
import { ParkViews } from './parkViews.mjs'
// Homes stand where bright roofs persist in the satellite series. Their
// position is inferred; the architecture is generated from local types:
// painted concrete villas, bare block frames, stone houses and round towers.
export const STOREY = 3.1
const CHUNK = 512
const wallHead = `
attribute vec4 aLook;
#ifdef FOOTPRINT
 attribute vec4 aPanel;
 attribute vec3 aTone;
#endif
flat varying vec4 vLook;
varying vec3 vSide;
flat varying vec3 vSpan;
flat varying vec3 vTone;
`
// Local coordinates in metres, before the instance is turned and placed.
const wallVertex = `
 vLook=aLook;
 #ifdef FOOTPRINT
  vSide=vec3(aPanel.xy,step(.5,normal.y));
  vSpan=vec3(aPanel.z,aPanel.w,aPanel.w);
  vTone=aTone;
 #else
 vec3 size=vec3(1.);
 #ifdef USE_INSTANCING
  size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 #endif
 #ifdef USE_INSTANCING_COLOR
  vTone=instanceColor;
 #else
  vTone=vec3(1.);
 #endif
 vSpan=size;
 vSide=vec3(0.);
 #ifdef ROUND
  if(abs(normal.y)>.5)vSide=vec3(position.x*size.x,position.z*size.z,1.);
  else {
   vSpan.x=6.2831853*size.x*.5;
   vSide=vec3(uv.x*vSpan.x,position.y*size.y,0.);
   // Keep apertures above the footing even on the downhill face.
   if(aLook.w>.5)vSide.y-=size.y-(aLook.y*${STOREY}+.6);
  }
 #else
  // The low two bits select the porch. A balcony can face the road
  // independently of which side opens to the yard.
  if(aLook.w>1.5){
   vLook.w=(mod(aLook.w,4.)-2.5)*normal.z>.25?2.:1.;
   if((aLook.w>7.5?-normal.z:normal.z)>.5&&aLook.w>3.5)vLook.w+=4.;
  }
  if(abs(normal.x)>.5){vSide=vec3((position.z*normal.x+.5)*size.z,position.y*size.y,0.);vSpan.x=size.z;}
  else if(abs(normal.z)>.5)vSide=vec3((-position.x*normal.z+.5)*size.x,position.y*size.y,0.);
  else vSide=vec3(position.x*size.x,position.z*size.z,1.);
 #endif
 #endif
`
const head = `
flat varying vec4 vLook; // seed, floors, style, parts
varying vec3 vSide;
flat varying vec3 vSpan;
flat varying vec3 vTone;
float h1(float n){return fract(sin(n)*43758.5453);}
float h2(vec2 n){return fract(sin(dot(n,vec2(127.1,311.7)))*43758.5453);}
float bar(float x,float w,float a){return (1.-smoothstep(w-a,w+a,abs(x)))*min(1.,1.55*w/a);}
`
const color = `
 float seed=vLook.x,style=vLook.z;
 vec4 g0=texture2D(uNoise,vW.xz*.021+vW.y*.013),g1=texture2D(uNoise,vec2(vSide.x*.05+seed,vSide.y*.017)),g2=texture2D(uNoise,vSide.xy*.21+seed);
 float far=length(cameraPosition-vW);
 float roof=step(.5,vSide.z);
 vec3 stoneW=vec3(1.);
 vec3 plaster=texture2D(uStucco,vSide.xy*.23+seed).rgb/vec3(.2747,.2261,.156);
 vec3 tone=vTone;
 float glassy=0.,lit=0.,entryLamp=0.,sunGlass=0.;
 vec2 st=vSide.xy;
 float facade=vLook.w;
 #ifdef FOOTPRINT
  // The measured perimeter doubles as the foundation, door and fascia.
  // Window spacing follows each wall, including the returns of L-shaped homes.
  if(roof<.5&&facade>.5){
   if(st.y<0.){
    facade=0.;style=1.;tone=vec3(.165,.14,.107);
   }else if(facade>2.5&&abs(st.x-vSpan.x*.5)<.675&&st.y<2.35){
    facade=0.;style=5.;tone=mix(vec3(.085,.04,.022),vec3(.025,.048,.053),h1(seed));
   }else if(st.y>vLook.y*${STOREY}){
    facade=0.;tone*=.78;
   }else if(vSpan.x<1.9)facade=0.;
  }
 #endif
 float edge=max(.002,max(fwidth(st.x),fwidth(st.y))*.6);
 float detail=1.-smoothstep(.035,.16,edge);
 vec2 relief=vec2(0.);
 if(roof<.5&&(style>.5&&style<1.5||style>2.5&&style<3.5)){
  vec2 c=st*(style>2.5?.44:.31)+seed;
  vec3 rock=texture2D(uStoneN,c).xyz;
  relief=(rock.xy*2.-1.)*.82*(1.-smoothstep(30.,106.,far));
  vec3 blocks=texture2D(uStone,c).rgb/vec3(.245,.196,.139);
  float moss=(style>2.5?.19:.06)+.23*(1.-smoothstep(.05,1.7,st.y))*g0.a;
  stoneW=mix(blocks,texture2D(uMoss,c).rgb/vec3(.088,.067,.038),moss);
  stoneW=mix(vec3(1.),stoneW,.81)*mix(1.,rock.z*1.06,.85);
 }else if(style>1.5&&style<2.5){
  // Bare concrete blocks in forty by twenty courses.
  vec2 b=st/vec2(.4,.2);b.x+=floor(b.y)*.5;
  vec2 localBlock=fract(b)-.5,q=abs(localBlock),a=edge/vec2(.4,.2);
  float joint=max(smoothstep(.46-a.x,.47+a.x,q.x),smoothstep(.43-a.y,.45+a.y,q.y))*(1.-smoothstep(.25,.8,a.y));
  stoneW=vec3(1.-.46*joint)*(.83+.33*h2(floor(b)))*mix(vec3(1.),plaster,.53);
  vec2 lip=smoothstep(vec2(.414,.365)-a,vec2(.465,.433)+a,q);
  relief=sign(localBlock)*lip*(1.-joint)*.39*detail;
 }else stoneW=mix(vec3(1.),plaster,.47);
 if(style<.5&&roof<.5&&detail>.01){
  // Fine render catches grazing light. Reuse the stone normal at a much
  // smaller scale than the masonry so it reads as grit in the limewash.
  relief=(texture2D(uStoneN,st*1.56+seed).xy*2.-1.)*.155*detail;
 }
 vec3 surface=tone*stoneW;
 float stains=smoothstep(.45,.75,g1.r*.65+g1.a*.35);
 surface*=mix(1.,.72,stains*.62)*(.9+.2*g0.a);
 // A warm stone or dark metal reveal, selected once per building.
 vec3 trim=mix(vec3(.28,.185,.11),vec3(.052,.096,.099),step(.53,h1(seed*5.3)));
 trim=mix(trim,tone*.68,step(.72,h1(seed*2.9)));
 if(roof<.5&&facade>.5){
  float floors=max(1.,vLook.y),level=floor(st.y/${STOREY}),y=st.y-level*${STOREY};
  float count=max(1.,floor((vSpan.x-.7)/(style>2.5?3.3:2.55)));
  float cell=vSpan.x/count,ix=floor(st.x/cell),x=st.x-(ix+.5)*cell;
  float id=h2(vec2(ix+seed*17.,level*7.+vSpan.x+seed));
  vec2 half_=style>2.5?vec2(.34,.44):vec2(.52+.22*h1(seed*3.7),.68);
  float base_=style>2.5?1.05:.95;
  float centre=abs((ix+.5)*cell-vSpan.x*.5);
  bool entrance=mod(vLook.w,4.)>1.5&&level<.5&&centre<1.46;
  bool balcony=vLook.w>4.5&&level==1.&&centre<cell*.52;
  bool on=level>=0.&&level<floors&&(balcony||id>.17)&&!entrance;
  if(balcony){base_=.073;half_=vec2(.696,1.108);}
  vec2 p=vec2(x,y-base_-half_.y);
  // Rounded heads on roughly a third of the houses.
  float arch=step(.66,h1(seed*9.1))*half_.x*.8;
  vec2 q=abs(p)-half_;
  float dist=max(q.x,q.y);
  if(arch>0.&&p.y>half_.y-arch)dist=max(length(vec2(p.x,(p.y-half_.y+arch)*half_.x/arch))-half_.x,q.x);
  // Projecting slab edges leave a shadow over the plaster. Stone houses
  // have narrow pale courses instead, with a little hand-laid variation.
  float top=floors*${STOREY}-st.y;
  float runoff=smoothstep(.48,.72,g1.a*.77+g2.g*.23);
  float fringe=1.-smoothstep(.09,.74+1.36*runoff,top);
  surface*=1.-fringe*(.18+.26*runoff+.09*uRain);
  surface*=1.-.32*bar(top-.185,.041,edge);
  surface*=1.+.23*bar(top-.068,.023,edge);
  if(vLook.w>4.5&&level<1.){
   float reach=mod(count,2.)>.5?1.61:cell*.5+1.03;
   float shade=bar(st.x-vSpan.x*.5,reach,.4+edge);
   surface*=1.-shade*.48*smoothstep(1.68,2.96,y);
  }
  if(style<.5||abs(style-2.)<.5){
   float endY=${STOREY}-y;
   surface*=1.-.28*(1.-smoothstep(.09,.37,endY))*(.7+.3*g1.g);
   float band=bar(endY-.09,.074,edge);
   surface=mix(surface,mix(tone,trim,.50),band*.83);
   surface*=1.-.18*bar(endY-.18,.023,edge)*detail;
   surface*=1.-.25*(1.-smoothstep(.1,.64,top))*stains;
   if(style<.5){
    float margin=min(st.x,vSpan.x-st.x);
    surface=mix(surface,mix(trim,tone,.48),bar(margin,.16,edge)*.70);
   }
  }else{
   float course=bar(y-2.81+(g2.a-.5)*.038,.065,edge);
   surface=mix(surface,vec3(.49,.465,.412)*stoneW,course*.67);
  }
  if(on&&abs(p.x)<half_.x+.26+edge){
   float outline=1.-smoothstep(.118-edge,.118+edge,dist);
   float hole=1.-smoothstep(-edge,edge,dist);
   float bevel=bar(dist-.094,.015,edge)*detail;
   vec3 surround=style>2.5?vec3(.51,.455,.38)*stoneW:trim;
   surface*=1.-.32*bar(dist-.106,.077,edge)*detail;
   surface=mix(surface,surround*(.83+.31*g2.a)+bevel*.09,outline*.91);
   vec2 edgeN=sign(p)*(q.x>q.y?vec2(1.,0.):vec2(0.,1.));
   relief=mix(relief,edgeN*.47,bar(dist-.097,.023,edge)*detail);
   // A cast sill, a short shadow and damp vertical streaks underneath.
   float under=base_-y;
   float within=bar(x,half_.x+.17,edge);
   float wetTrail=smoothstep(.51,.72,g1.a*.6+g2.r*.4)*(1.-smoothstep(.07,.93,under));
   surface*=1.-within*smoothstep(.06,.11,under)*(.37*(1.-smoothstep(.10,.28,under))+.29*wetTrail);
   surface=mix(surface,surround*1.3+.055,within*bar(under-.066,.046,edge));
   // Recessed glass. The visible jamb and soffit change with view angle.
   if(hole>.001){
    vec3 N=normalize(vNormal*mat3(viewMatrix)),eye=normalize(cameraPosition-vW);
    vec3 tangent=cross(N,vec3(0.,1.,0.));
    #ifdef ROUND
     tangent=-tangent;
    #endif
    vec2 shift=vec2(dot(eye,tangent),eye.y)*(.17/max(.23,dot(eye,N)));
    vec2 uv=p-shift;
    float inner=max(abs(uv.x)-half_.x,abs(uv.y)-half_.y);
    if(arch>0.&&uv.y>half_.y-arch)inner=length(vec2(uv.x,(uv.y-half_.y+arch)*half_.x/arch))-half_.x;
    float recess=1.-smoothstep(-.045-edge,-.045+edge,inner);
    recess=mix(1.,recess,detail);
    float bevelSide=step(abs(uv.y)-half_.y,abs(uv.x)-half_.x);
    vec3 jamb=surround*(.26+.39*smoothstep(-.05,.09,-uv.y));
    jamb*=.55+.45*smoothstep(-.045,.095,inner);
    jamb=mix(jamb,trim*1.16+.045,bar(inner+.023,.021,edge)*detail);
    float cross_=max(bar(uv.x,.022,edge),bar(uv.y-.29,.026,edge))*detail;
    float shutter=balcony?0.:step(.82,h1(id*91.));
    float curtains=smoothstep(.10,.23,abs(uv.x-shift.x)-.28*h1(id*13.4))*step(.54,h1(id*3.33));
    float folds=.7+.26*sin((uv.x-shift.x)*49.)*detail;
    vec3 pane=mix(vec3(.010,.017,.023),vec3(.14,.12,.095)*folds,curtains);
    float slats=.8+detail*.26*sin(uv.y*81.);
    pane=mix(pane,vec3(.092,.055,.031)*slats,shutter);
    pane=mix(pane,vec3(.19,.17,.135),cross_);
    pane*=.39+.61*smoothstep(.0,.24,-inner);
    pane*=1.-.42*detail*smoothstep(half_.y-.31,half_.y,uv.y);
    surface=mix(surface,mix(jamb,pane,recess),hole);
    relief=mix(relief,-mix(vec2(0.,sign(uv.y)),vec2(sign(uv.x),0.),bevelSide)
      *1.25*(1.-recess)*detail,hole);
    glassy=hole*recess*(1.-shutter)*(1.-cross_);
    // Ironwork sits in front of the glass. Work in metres on the outer
    // face so the grille and recessed mullions move independently.
    if(!balcony&&detail>.01&&(level<1.||id>.78)){
     vec2 iron=p+.19*shift;
     float spacing=half_.x/4.;
     float rod=(fract(iron.x/spacing+.5)-.5)*spacing;
     float upright=bar(rod,.011,edge);
     float strap=bar(abs(iron.y)-half_.y*.67,.018,edge);
     float diamond=abs(rod)+abs(iron.y)*.48;
     float fret=bar(diamond-spacing*.5,.009,edge);
     float mask=max(max(upright,strap),fret)*detail*hole;
     vec3 rail=mix(vec3(.018,.022,.021),trim*.51,.24);
     rail+=vec3(.134,.107,.069)*bar(rod+.006,.004,edge)*detail;
     rail=mix(rail,vec3(.39,.25,.104),upright*strap*.76);
     surface=mix(surface,rail,mask);
     glassy*=1.-mask;
     relief*=1.-mask;
    }
    sunGlass=glassy*(.92-.34*curtains);
    lit=glassy*step(.44,h1(id*37.7+seed))*(1.-.5*curtains)*(.58+.42*h1(id*21.));
   }
  }
 }else if(style>5.5){
  surface=tone*(.84+.31*g2.a+.53*roof);
 }else if(roof<.5&&style>4.5){
  // Painted timber entrance with raised panels, iron hardware and a warm lamp.
  vec2 p=vec2(st.x-vSpan.x*.5,st.y);
  float joint=min(vSpan.x*.5-abs(p.x),vSpan.y-p.y);
  #ifdef FOOTPRINT
   joint=min(.675-abs(p.x),2.35-p.y);
  #endif
  float strip=bar(fract(p.x*7.)-.5,.027,edge*7.)*detail;
  surface=tone*(.63+.65*g1.g-.34*strip);
  float panel=max(abs(abs(p.x)-.261)-.201,abs(abs(p.y-1.14)-.50)-.423);
  surface*=1.-.58*bar(panel,.023,edge)*detail;
  surface*=1.+.48*bar(panel+.038,.013,edge)*detail;
  surface=mix(surface,vec3(.043,.038,.032),max(bar(p.x,.009,edge),1.-smoothstep(.062-edge,.062+edge,joint))*detail);
  surface=mix(surface,vec3(.45,.31,.13),bar(p.x+.092,.024,edge)*bar(p.y-1.07,.143,edge)*detail);
  entryLamp=bar(p.x,.41,edge)*bar(p.y-2.198,.071,edge);
  surface=mix(surface,vec3(.077,.081,.074),entryLamp);
 }else if(roof<.5&&style>3.5){
  // Reinforcing rings on the rooftop cisterns.
  float wave=cos(st.y*29.32);
  surface=tone*(.86+.14*g2.r+.095*wave*detail);
  surface*=.62+.38*smoothstep(0.,.18,st.y);
 }else if(roof<.5&&vSpan.y<1.&&style<.5){
  surface=mix(surface,trim,bar(vSpan.y-st.y,.095,edge)*.71);
 }
 if(roof>.5&&style<3.5){
  surface=mix(vec3(.2,.185,.16),tone*.7,.3)*(.7+.5*g0.r)*plaster;
  float setback=min(vSpan.x*.5-abs(st.x),vSpan.z*.5-abs(st.y));
  surface*=1.-.38*(1.-smoothstep(.14,.88,setback))*step(.5,vLook.w);
 }
 float foot=(1.-smoothstep(.1,1.3+g2.r,st.y))*(1.-roof)*step(style,3.5);
 surface*=mix(vec3(1.),vec3(.63,.55,.44),foot*.62);
 diffuseColor.rgb=surface*(1.-uRain*(.078+.16*roof+.13*stains)*(1.-glassy));
`
const normal = `
 if(dot(relief,relief)>.000001){
  vec3 nW=normalize(normal*mat3(viewMatrix));
  vec3 tW=cross(nW,vec3(0.,1.,0.));
  #ifdef ROUND
   tW=-tW;
  #endif
  normal=normalize(mat3(viewMatrix)*(nW+tW*relief.x+vec3(0.,relief.y,0.)));
 }
`
const light = `
 if(glassy>.01){
  vec3 nw=normalize(normal*mat3(viewMatrix)),eyeW=normalize(vW-cameraPosition),rw=reflect(eyeW,nw);
  float fr=.06+.7*pow(1.-abs(dot(nw,eyeW)),4.);
  outgoingLight+=skyTint(rw)*fr*sunGlass*smoothstep(-.3,.2,rw.y);
  outgoingLight+=uSunlight*uSunPower*.42*pow(max(0.,dot(rw,uSun)),210.)*sunGlass;
  vec3 warmth=mix(vec3(1.82,.88,.32),vec3(1.37,1.13,.89),h1(seed*2.1));
  outgoingLight+=warmth*lit*max(uNight,uDusk*.55)*(.55+.45*h1(seed*7.));
 }
 outgoingLight+=vec3(1.5,.79,.35)*entryLamp*max(uNight,uDusk*.62);
`
export function wallMaterial(round = false, footprint = false) {
  return earth('house', {
    defines: footprint ? '#define FOOTPRINT\n' : round ? '#define ROUND\n' : '',
    vertexHead: wallHead,
    vertex: wallVertex,
    head,
    color,
    normal,
    light,
  })
}
export const boxUnit = (() => {
  const g = new T.BoxGeometry(1, 1, 1)
  g.translate(0, 0.5, 0)
  // The underside is never visible.
  const i = [...g.index.array]
  i.splice(18, 6)
  g.setIndex(i)
  return g
})()
export const drumUnit = (() => {
  // Cisterns and their lids sit flush on a support. Drop the hidden faces.
  const g = new T.CylinderGeometry(0.5, 0.5, 1, 14, 1).translate(0, 0.5, 0)
  g.setIndex([...g.index.array.slice(0, g.groups[2].start)])
  g.clearGroups()
  return g
})()
export const towerUnit = new T.CylinderGeometry(0.4, 0.5, 1, 22, 1).translate(0, 0.5, 0)

export class Blocks {
  constructor(geometry, material) {
    this.geometry = geometry
    this.material = material
    this.m = []
    this.c = []
    this.a = []
  }
  add(x, y, z, w, h, d, yaw, tone, look) {
    const c = cos(yaw),
      s = sin(yaw)
    this.m.push(c * w, 0, -s * w, 0, 0, h, 0, 0, s * d, 0, c * d, 0, x, y, z, 1)
    this.c.push(tone.r, tone.g, tone.b)
    this.a.push(...look)
  }
  finish(parent, cast = true) {
    const n = this.m.length / 16
    if (!n) return null
    const g = this.geometry.clone()
    g.setAttribute('aLook', new T.InstancedBufferAttribute(new Float32Array(this.a), 4))
    const mesh = new T.InstancedMesh(g, this.material, n)
    mesh.instanceMatrix.array.set(this.m)
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.c), 3)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    parent.add(mesh)
    return mesh
  }
}
const paints = [
  0xf4f1ea, 0xeee8dc, 0xe7d3b9, 0xddbb91, 0xf5eddd, 0xd7d5c8, 0xe1bda6, 0xbfcfce, 0xf2ead6, 0xfaf8f4,
].map((c) => C(c).multiplyScalar(0.68))
const stones = [0xb3aa9b, 0xa39a8b, 0x958e84, 0xbdb29f].map((c) => C(c).multiplyScalar(0.55))
const block = C(0x9a968e).multiplyScalar(0.62),
  tankTones = [C(0xe8ecee).multiplyScalar(0.75), C(0xdfe5e8).multiplyScalar(0.7), C(0x2d3338)]

// Add only upper-storey projections, leaving the yards and the existing
// colliders alone. The lip, soffit and rails use the same near batch.
function roadsideFacade(ground, h, c, at, part, y, style, tone, seed) {
  const [u,, w, d, floors] = part
  if (!ground.net || w < 4.4 || style === 3) return 0
  const gap = (x, side, offset = 0) => ground.net.near(...at(u + x, side * (d / 2 + offset))).gap
  const side = gap(0, 1) < gap(0, -1) ? 1 : -1
  if (gap(0, side) > 8.5) return 0
  const add = (x, height, out, l, t, depth, colour, finish, underside = false) => {
    const [px, pz] = at(u + x, side * (d / 2 + out))
    // boxUnit omits its base. Turn the soffit 180 degrees around X so
    // the closed face points down, retaining positive winding.
    const sign = underside ? -1 : 1
    c.fine.add(px, y + height + (underside ? t : 0), pz, l, sign*t, sign*depth,
      h.yaw, colour, [seed, 0, finish, 0])
  }
  const pale = tone.clone().lerp(C(0xd5cfb7), .38)
  if (style === 2) {
    // Exposed poured concrete frame on the unfinished houses.
    for (const x of [w / 2 - .15, .15 - w / 2])
      add(x, 0, .014, .29, floors * STOREY, .113, pale, 0)
    for (let i = 1; i <= floors; i++)
      add(0, i * STOREY - .24, .059, w, .225, .116, pale, 0)
    return 0
  }
  if (floors < 2 || h.id % 5 === 0) return 0
  const count = max(1, floor((w - .7) / 2.55))
  const span = min(w - .27, count % 2 ? 3.22 : w / count + 2.06)
  // Check the ends and middle against the actual road curve.
  if ([-.5, 0, .5].some(t => gap(span * t, side, .82) < .45)) return 0
  const iron = C(h.id % 3 ? 0x353b3a : 0x5a4835)
  const edge = span / 2 - .078, n = Math.ceil(edge * 2 / .239)
  add(0, STOREY - .177, .381, span, .182, .867, pale, 0)
  add(0, STOREY - .209, .392, span - .125, .044, .793, iron, 6, true)
  for (const x of [-edge, edge]) {
    add(x, STOREY + .952, .367, .058, .068, .775, iron, 6)
    add(x, STOREY + .102, .367, .036, .038, .754, iron, 6)
    add(x, STOREY, .385, .036, .977, .036, iron, 6)
  }
  for (let i = 0; i <= n; i++) {
    const t = i === 0 || i === n ? .061 : .027
    add(edge * (2 * i / n - 1), STOREY, .746, t, .984, t, iron, 6)
  }
  add(0, STOREY + .105, .746, span - .12, .034, .045, iron, 6)
  add(0, STOREY + .956, .746, span - .06, .068, .071, iron, 6)
  return side > 0 ? 4 : 8
}

export function homeStyle(h) {
  const r = rng(h.id * 7919 + 17)
  for (let i = 0; i < 4; i++) r()
  const a = r()
  const style = h.mapped ? 0 : a < 0.7 ? 0 : a < 0.8 ? 1 : a < 0.93 ? 2 : 3
  const round = style === 3 && r() < 0.6
  const tone = (
    style === 0
      ? paints[floor(r() * paints.length)]
      : style === 2
        ? block
        : stones[floor(r() * stones.length)]
  )
    .clone()
    .multiplyScalar(0.84 + r() * 0.26)
  if (h.tone) return { r, style: 0, round: false, tone: C(h.tone).multiplyScalar(0.72) }
  return { r, style, round, tone }
}
export class Village {
  constructor(ground, solids) {
    this.group = new T.Group()
    this.group.name = 'Homes'
    this.chunks = new Map()
    this.shadows = []
    const wall = wallMaterial(),
      drum = wallMaterial(true),
      footprint = wallMaterial(false, true)
    this.materials = { wall, drum, footprint }
    const chunk = (x, z) => {
      const k = floor(x / CHUNK) + ':' + floor(z / CHUNK)
      if (!this.chunks.has(k))
        this.chunks.set(k, {
          box: new Blocks(boxUnit, wall),
          tower: new Blocks(towerUnit, drum),
          fine: new Blocks(boxUnit, wall),
          tank: new Blocks(drumUnit, drum),
          x: (floor(x / CHUNK) + 0.5) * CHUNK,
          z: (floor(z / CHUNK) + 0.5) * CHUNK,
        })
      return this.chunks.get(k)
    }
    const parks = ground.atlas && new ParkViews()
    for (const h of ground.homes) {
      const id = parks && parkFor(h)
      if (id) parks.add(id, h, ground, solids, this.shadows)
      else this.build(h, chunk(h.x, h.z), ground, solids)
    }
    if (parks) parks.finish(this.group)
    for (const c of this.chunks.values()) {
      c.near = new T.Group()
      c.box.finish(this.group)
      c.tower.finish(this.group)
      c.outlines?.finish(this.group, footprint)
      c.fine.finish(c.near)
      c.tank.finish(c.near)
      this.group.add(c.near)
      // Instance attributes now hold the data. Release their JS staging arrays.
      c.box = c.tower = c.fine = c.tank = c.outlines = null
    }
  }
  build(h, c, ground, solids) {
    const { r, style, round, tone } = homeStyle(h)
    const seed = r() * 10,
      co = cos(h.yaw),
      si = sin(h.yaw)
    const at = (u, v) => [h.x + co * u + si * v, h.z - si * u + co * v]
    const floors = max(1, h.floors)
    let low = h.y
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const [x, z] = at((a * h.w) / 2, (b * h.d) / 2)
      low = min(low, ground.lattice(x, z))
    }
    const y = h.y + 0.25,
      under = low - 0.7
    if (h.outline?.length >= 3) {
      const H = h.height > 0 ? h.height : floors * STOREY
      const outlines = (c.outlines ??= new Footprints())
      outlines.add(h, under, H, floors, STOREY, seed, style, tone)
      solids?.box(h.x, h.z, h.w / 2, h.d / 2, h.yaw, under, h.y + H)
      this.shadows.push({ x: h.x, z: h.z, y: h.y, h: H, r: hypot(h.w, h.d) * 0.42 })
      return
    }
    const foot = stones[floor(r() * stones.length)].clone().multiplyScalar(0.8)
    if (round) {
      const w = clamp(min(h.w, h.d), 5, 9),
        H = max(2, floors) * STOREY + 0.6
      c.tower.add(h.x, under, h.z, w, H + y - under, w, h.yaw, tone, [seed, max(2, floors), 3, 1])
      c.tank.add(h.x, y + H, h.z, w * 0.83, 0.4, w * 0.83, h.yaw, tone, [seed, 0, 3, 0])
      c.tank.add(h.x, y + H + 0.4, h.z, w * 0.86, 0.15, w * 0.86, h.yaw, foot, [seed, 0, 3, 0])
      solids?.disc(h.x, h.z, w / 2, under, y + H)
      this.shadows.push({ x: h.x, z: h.z, y, h: H, r: w * 0.6 })
      return
    }
    // Two overlapping blocks break up the larger houses.
    const parts = []
    if (h.w > 11 && r() < 0.75) {
      const k = 0.52 + r() * 0.16,
        flip = r() < 0.5 ? -1 : 1,
        drop = floors > 1 && r() < 0.65 ? 1 : 0
      parts.push([(flip * h.w * (1 - k)) / 2, 0, h.w * k, h.d, floors])
      parts.push([
        (-flip * h.w * k) / 2,
        h.d * (r() - 0.5) * 0.18,
        h.w * (1 - k),
        h.d * (0.74 + r() * 0.1),
        floors - drop,
      ])
    } else parts.push([0, 0, h.w, h.d, floors])
    c.box.add(h.x, under, h.z, h.w + 0.5, y - under, h.d + 0.5, h.yaw, foot, [seed, 0, 1, 0])
    // The first wall instance carries the entrance. Its side is selected
    // after the roof details so existing seeds keep the same layout.
    const entryFlag = c.box.a.length + 3
    for (const [n, [u, v, w, d, f]] of parts.entries()) {
      const [x, z] = at(u, v),
        H = f * STOREY
      c.box.add(x, y, z, w, H, d, h.yaw, tone, [seed + n, f, style, 1])
      const rim = tone.clone().multiplyScalar(style === 2 ? 0.95 : 1.05)
      // The projecting concrete lip casts a real shadow over the top floor.
      // Stay within the stone footing, including on the steeper terraces.
      if (style === 0 && !n)
        c.fine.add(x, y + H - 0.16, z, w + 0.21, 0.135, d + 0.21, h.yaw, rim, [seed, 0, 0, 0])
      for (const [a, b, l, t] of [
        [0, -d / 2 + 0.08, w, 0.16],
        [0, d / 2 - 0.08, w, 0.16],
        [-w / 2 + 0.08, 0, 0.16, d - 0.32],
        [w / 2 - 0.08, 0, 0.16, d - 0.32],
      ]) {
        const [px, pz] = at(u + a, v + b)
        c.fine.add(px, y + H, pz, l, 0.85, t, h.yaw, rim, [seed, 0, style, 0])
      }
      if (!n && w > 6 && d > 6) {
        const [px, pz] = at(u + w * 0.22, v - d * 0.2)
        c.box.add(px, y + H, pz, 2.9, 2.5, 3.4, h.yaw, tone, [seed + 3, 1, style, 0])
        c.fine.add(px, y + H + 2.5, pz, 3.12, 0.15, 3.62, h.yaw, rim, [seed, 0, style, 0])
        const count = 1 + floor(r() * 2.4),
          tint = tankTones[r() < 0.8 ? floor(r() * 2) : 2]
        for (let k = 0; k < count; k++) {
          const [tx, tz] = at(u - w * 0.26 + k * 1.5, v + d * 0.22)
          c.tank.add(tx, y + H + 0.3, tz, 1.25, 1.5, 1.25, 0, tint, [seed, 0, 4, 0])
          c.tank.add(tx, y + H + 1.8, tz, 0.59, 0.11, 0.59, 0, tankTones[2], [seed, 0, 4, 0])
          c.fine.add(tx, y + H, tz, 1.1, 0.3, 1.1, h.yaw, block, [seed, 0, 2, 0])
        }
      }
      solids?.box(x, z, w / 2, d / 2, h.yaw, under, y + H)
    }
    // Entrance: a porch slab on two posts and a wooden door on the wider wall.
    const [, , w, d] = parts[0],
      either = r() < 0.5 ? 1 : -1,
      side = h.side ?? either,
      out = side * (d / 2)
    const [dx, dz] = at(parts[0][0], out + side * 0.03),
      door = C([0x5a3a20, 0x33464c, 0x6d4c2b, 0x7c2f22][floor(r() * 4)]).multiplyScalar(0.8)
    c.box.a[entryFlag] = (side > 0 ? 3 : 2) + roadsideFacade(ground, h, c, at, parts[0], y, style, tone, seed)
    c.fine.add(dx, y, dz, 1.35, 2.35, 0.1, h.yaw, door, [seed, 0, 5, 0])
    c.fine.add(dx, y + 2.35, dz, 1.61, 0.12, 0.23, h.yaw, foot, [seed, 0, 1, 0])
    if (style !== 2) {
      const [px, pz] = at(parts[0][0], out + side * 0.75)
      c.fine.add(px, y + 2.65, pz, min(w, 3.4), 0.18, 1.5, h.yaw, tone, [seed, 0, 0, 0])
      for (const e of [-1, 1]) {
        const [qx, qz] = at(parts[0][0] + e * (min(w, 3.4) / 2 - 0.2), out + side * 1.35)
        c.fine.add(qx, y - 0.2, qz, 0.22, 2.9, 0.22, h.yaw, tone, [seed, 0, 0, 0])
      }
    }
    const [sx, sz] = at(parts[0][0], out + side * 0.75)
    c.fine.add(sx, y - 0.9, sz, min(w, 3.6), 0.9, 1.6, h.yaw, foot, [seed, 0, 1, 0])
    this.shadows.push({
      x: h.x,
      z: h.z,
      y,
      h: floors * STOREY,
      r: hypot(h.w, h.d) * 0.42,
    })
  }
  update(eye, reach) {
    for (const c of this.chunks.values())
      c.near.visible = max(abs(eye.x - c.x), abs(eye.z - c.z)) < CHUNK / 2 + reach
  }
}
