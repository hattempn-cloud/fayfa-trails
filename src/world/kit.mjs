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
  basalt: 14,
  brassSign: 15,
  enamel: 16,
  aged: 17,
  plank: 18,
  litSign: 19,
  led: 20,
  basket: 21,
  pebble: 22,
}
const vertexHead = 'attribute vec3 aFinish;attribute vec3 color;varying vec3 vFinish;varying vec3 vPaint;\n'
const head = `
varying vec3 vFinish;varying vec3 vPaint;
uniform sampler2D uSigns;
uniform sampler2D uSouqWall;
uniform sampler2D uSouqWallN;
uniform sampler2D uSouqPave;
uniform sampler2D uSouqPaveN;
#ifdef MARKET_LIGHT_GRID
 uniform highp sampler2D uCourtLights;
#endif
`
const color = `
 float kind=floor(vFinish.z+.5);vec2 st=vFinish.xy;
 float away=length(cameraPosition-vW);
 vec4 a0=texture2D(uNoise,st*.037+vW.xz*.003),a1=texture2D(uNoise,st*vec2(.31,.057));
 vec2 bumps=vec2(0.);
 vec2 frameUV=st;
 vec3 tone=vPaint;float shine=0.;vec3 emit=vec3(0.);float dent=1.;
 if(kind<.5){
  // Split slate laid with shims, made in blender/souq_stone.py. The tint
  // only leans the palette, so grey and rust slabs keep their own colour.
  frameUV=st*.3125;
  vec3 s=texture2D(uSouqWall,frameUV).rgb;
  vec3 stoneR=texture2D(uSouqWallN,frameUV).xyz;
  bumps=(stoneR.xy*2.-1.)*1.1;
  tone=s*mix(vec3(dot(tone,vec3(.3,.59,.11))),tone,.62)*4.3*mix(1.,stoneR.z,.6)*(.8+.38*a0.a);
  tone*=1.-.28*uRain;
 }else if(kind<1.5){
  // Terracotta render with the short worm-like furrows of a rolled finish.
  vec3 s=texture2D(uStucco,st*.4).rgb/vec3(.2747,.2261,.156);
  vec2 q=st*1.55+.35*(texture2D(uNoise,st*.61).ra-.5);
  vec2 groove=vec2(texture2D(uNoise,q*vec2(1.,2.1)).a,texture2D(uNoise,q.yx*vec2(1.9,1.1)+.37).a)-.5;
  float cut=min(abs(groove.x),abs(groove.y));
  float furrow=1.-smoothstep(.01,.06,cut);
  tone*=mix(vec3(1.),s,.5)*(.8+.34*a0.r)*(1.-.36*furrow*(1.-smoothstep(9.,34.,away)));
  bumps=groove*.95*furrow;
 }else if(kind<2.5){
  float plank=floor(st.x/.16),seam=abs(fract(st.x/.16)-.5);
  float grain=texture2D(uNoise,vec2(st.x*1.3+plank*.37,st.y*.09)).a;
  vec4 fibres=texture2D(uNoise,vec2(st.x*2.95+grain*.041,st.y*.212));
  float wood=.65+.47*grain+.32*(fibres.r-.46);
  bumps=vec2((fibres.a-.46)*.28,(a1.g-.5)*.085);
  tone*=wood*(.8+.32*fract(plank*.618))*vec3(.96,.89,.91);
  shine=.16;
  float w=fwidth(st.x/.16);
  tone*=1.-.55*smoothstep(.47-w,.49,seam)*(1.-smoothstep(.3,.9,w));
  // Sun-bleached and stained timber instead of one saturated orange.
  tone=mix(vec3(dot(tone,vec3(.3,.59,.11))),tone,.84+.14*a1.r)*(.88+.24*a0.a);
 }else if(kind<3.5){
  // Irregular flags in pale mortar with world-aligned joints. The same
  // pattern continues through the gate onto the fork and into each doorway.
  vec2 q=mat2(.921,-.39,.39,.921)*vW.xz*.238;
  frameUV=q;
  vec4 z=texture2D(uNoise,vW.xz*.12);
  vec3 slabN=texture2D(uSouqPaveN,q).rgb;
  vec3 dye=mix(vec3(1.02,.99,.93),vec3(1.17,1.05,.89),z.a);
  tone=texture2D(uSouqPave,q).rgb*mix(vec3(dot(tone,vec3(.3,.59,.11))),tone,.6)*3.95*dye*(.7+.56*z.r);
  tone*=mix(1.,.59,uRain);
  bumps=(slabN.xy*2.-1.)*1.25;
  dent=slabN.z;
  shine=(.21+.31*z.g+.41*uRain)*dent;
 }else if(kind<4.5){
  float u=fract(st.x/.25),v=st.y;
  float w=fwidth(st.x/.25);
  float tri=smoothstep(-w,w,(1.-v)-abs(u-.5)*2.);
  // Quartz chips set in dark plaster between two pale courses.
  vec4 chip=texture2D(uNoise,st*vec2(2.1,.62));
  tri=max(tri,smoothstep(.055,.03,min(v,1.-v)));
  tone=mix(vec3(.05,.047,.045),vec3(.62,.585,.52)*(.62+.6*chip.r)*(.8+.4*chip.a),tri)*(.8+.35*a0.a);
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
  vec2 q=st*vec2(100.531,141.);
  float strands=sin(q.x+q.y)*sin(q.x-q.y);
  float h=mix(.59,smoothstep(-.48,.53,strands),1.-smoothstep(.8,2.9,length(fwidth(q))));
  bumps=.24*vec2(sin(2.*q.x),-sin(2.*q.y));
  tone*=.31+.83*h;
  emit=vec3(1.,.41,.095)*mix(.13,.8,(1.-h)*(1.-h))*(uNight*.8+uDusk*.36+.022);
 }else if(kind<12.5){tone*=.6+.8*a1.r;}
 else if(kind<13.5){
  vec2 uv=st*vec2(1.75,.22)+.04*a1.rg;
  vec4 fibres=texture2D(uNoise,uv);
  float seam=abs(fibres.a-.49);
  float crease=1.-smoothstep(.014,.065+fwidth(seam),seam);
  float textureL=dot(texture2D(uRock,uv*.36).rgb,vec3(3.2,7.1,1.8));
  tone*=mix(.8,1.12,smoothstep(.18,.79,fibres.r))*(.83+.34*a1.a);
  tone*=mix(.74,1.36,smoothstep(.18,1.92,textureL))*(1.-.24*crease);
 }
 else if(kind<14.5){
  vec2 uv=st*.76;
  vec3 rock=texture2D(uRock,uv).rgb;
  float tint=dot(rock,vec3(.26,.61,.13));
  vec3 roughN=texture2D(uRockN,uv).rgb*2.-1.;
  bumps=roughN.xy*.86;
  tone*=clamp(.54+3.6*tint,.55,1.41)*(.62+.62*a1.a)*vec3(.96,.985,1.);
  dent=clamp(roughN.z,.58,1.);
  shine=.08;
 }else if(kind<15.5){
  tone=texture2D(uSigns,st).rgb;
  float gild=smoothstep(.15,.68,tone.r);
  shine=.06+.36*gild;
  tone*=1.-.8*gild*uNight;
  emit=tone*gild*.043;
  // Blue-white backlight behind the cut metal script, with a broader penumbra.
  float rim=textureLod(uSigns,st,3.2).r+.64*textureLod(uSigns,st,4.5).r;
  emit+=vec3(.36,.452,1.)*max(.0,rim-.093)*(1.-gild)*1.68*uNight;
  emit+=vec3(.021,.017,.028)*uNight*(1.-gild);
 }else if(kind<16.5){
  // Painted sheet metal, sun-faded and chipped here and there.
  vec4 wear=texture2D(uNoise,st*vec2(.83,.31)+.13);
  tone*=(.84+.26*a0.a)*(.92+.14*wear.g);
  tone=mix(tone,vec3(.085,.05,.032),.5*smoothstep(.7,.8,wear.r));
  shine=.17;
 }else if(kind<17.5){
  frameUV=st*.3125;
  // Lime and earthen render wearing off the older courses beneath it.
  vec2 uv=st*vec2(.243,.36);
  vec4 n1=texture2D(uNoise,uv*.45),n2=texture2D(uNoise,uv*2.36);
  vec3 slate=texture2D(uSouqWall,st*.3125).rgb;
  vec3 stoneNormal=texture2D(uSouqWallN,st*.3125).xyz*2.-1.;
  vec3 chalk=texture2D(uStucco,uv*1.63).rgb/vec3(.2747,.2261,.156);
  float n=.67*n1.a+.22*n2.g+.11*texture2D(uNoise,uv*13.).a;
  float h=vW.y-1618.62;
  float boundary=.524+.062*exp(-.78*max(h,0.))+.032*sin(h*1.37);
  float exposed=1.-smoothstep(boundary-.018,boundary+.016,n);
  vec3 render=tone*mix(vec3(1.),chalk,.62)*(.59+.78*n1.r+.17*n2.a);
  vec3 base=mix(vec3(dot(slate,vec3(.3,.59,.11))),slate,.6)*vec3(.93,.84,.75)*mix(.64,1.41,n2.a);
  tone=mix(render,base,exposed);
  dent=.995-.39*(1.-smoothstep(.002,.024,abs(n-boundary)));
  bumps=mix((n2.ar-.5)*.27,stoneNormal.xy*1.16,exposed);
  tone*=.63+.37*smoothstep(-.02,1.25,h);
 }else if(kind<18.5){
  // Long grain on individual sawn boards, including end splits.
  float swirl=texture2D(uNoise,st*vec2(.094,.79)).a;
  vec2 grain=vec2(st.x*.096,st.y*2.61+swirl*.126);
  vec3 layers=texture2D(uNoise,grain).rgb;
  float split=texture2D(uNoise,grain*vec2(2.45,3.7)).a;
  tone*=(.52+.79*layers.r+.19*split)*mix(1.,.52,smoothstep(.78,.93,split));
  bumps=vec2((layers.g-.5)*.07,(split-.5)*.25);
  shine=.046;
 }else if(kind<19.5){
  tone=texture2D(uSigns,st).rgb;
  emit=tone*(.185+.19*uDusk+.47*uNight);
 }else if(kind<20.5){
  emit=tone*(.17+uDusk*.41+uNight*1.98);
 }else if(kind<21.5){
  // Woven palm fibre, with a bright source visible in the gaps.
  float weft=sin(st.y*171.+sin(st.x*201.)*.76);
  float warp=cos(st.x*201.06+st.y*8.);
  float gap=smoothstep(-.38,.27,weft)*smoothstep(-.54,.23,warp);
  gap=mix(gap,.286,smoothstep(.061,.47,length(fwidth(st))));
  tone*=.7+.25*weft+.16*warp;
  emit=(vec3(.38,.127,.025)+vec3(3.4,2.12,1.04)*gap)*(.32*uDusk+.82*uNight)*(.45+.55*exp(-st.y*4.));
 }else{
  // White quartz pebbles pressed into a strip of mortar.
  vec2 q=st*vec2(19.,21.),cell=floor(q),near=vec2(9.);float who=0.;vec2 to=vec2(0.);
  for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
    vec2 o=cell+vec2(float(i),float(j));
    vec2 at=o+.5+.36*sin(vec2(dot(o,vec2(127.1,311.7)),dot(o,vec2(269.5,183.3))))-q;
    float d=dot(at,at);
    if(d<near.x){near=vec2(d,near.x);who=fract(sin(dot(o,vec2(41.3,17.9)))*431.7);to=at;}
    else near.y=min(near.y,d);
  }
  float edge=sqrt(near.y)-sqrt(near.x),round=smoothstep(.03,.24,edge),far=smoothstep(7.,26.,away);
  round=mix(round,.72,far);
  tone=mix(vec3(.085,.075,.064),tone*(.55+.5*who)*(.8+.35*a1.a),round);
  bumps=-to*.9*round*(1.-far);
  dent=mix(.6,1.,round);
 }
 if(kind==3. && vW.x < -10. && vW.x > -32.){
   float d=length(max(abs(vW.xz-vec2(-21.8,79.7))-vec2(3.15,3.4),0.));
   float f=min(length(vW.xz-vec2(-12.49,82.98)),length(vW.xz-vec2(-14.73,82.62)));
   // Short contact shadows at the house, masonry return and furniture.
   vec2 g1=max(abs(vW.xz-vec2(-12.49,82.98))-vec2(.73,.254),0.);
   vec2 g2=max(abs(vW.xz-vec2(-14.73,82.62))-vec2(.93,.26),0.);
   float base=min(d,length(max(abs(vW.xz-vec2(-18.302,76.08))-vec2(.857,.725),0.)));
   float foot=min(length(vW.xz-vec2(-17.73,83.76))-.75,length(vW.xz-vec2(-11.07,76.77))-.53);
   float ledge=length(max(abs(vW.xz-vec2(-12.58,82.31))-vec2(1.16,1.48),0.));
   if(vW.y<1618.69)base=min(base,ledge);
   float edge=min(max(foot,0.),base);
   tone*=1.-.44*exp(-2.82*edge)-.203*exp(-13.1*edge);
   tone*=1.-.52*exp(-5.*min(dot(g1,g1),dot(g2,g2)));
   tone*=1.-.25*exp(-2.88*f*f);
   float shadow=min(abs(vW.z-72.69),abs(vW.z-86.78));
   tone*=1.-.41*exp(-2.54*shadow);
 }
 // Ambient visibility around the two basalt plinths, in the shop recess
 // and under the upper house. This survives the mobile no-SSAO preset.
 vec2 delta=vW.xz-vec2(42.72113,85.14912);
 if(abs(delta.x)<42. && abs(delta.y)<14.){
   vec2 p=mat2(.16725,.98591,-.98591,.16725)*delta;
   float h=vW.y-1619.3;
   float shaft=length(vec2(abs(p.x)-2.06,p.y));
   float nearWall=smoothstep(-5.6,-4.96,p.y)*(1.-smoothstep(-1.04,-.51,p.y))*smoothstep(1.7,2.58,abs(p.x));
   float shop=smoothstep(7.76,9.75,-p.y)*(1.-smoothstep(1.04,1.82,abs(p.x)))*(1.-smoothstep(2.54,3.08,h));
   float shelter=smoothstep(7.65,9.14,-p.y)*(1.-smoothstep(-3.4,-2.72,p.x))*(1.-smoothstep(2.52,2.85,h));
   tone*=1.-.58*shop-.55*shelter;
   float depth=-p.y;
   float deepShade=smoothstep(7.43,11.25,depth)*(1.-smoothstep(11.85,12.3,depth));
   float gallery=(1.-smoothstep(-3.32,-2.92,p.x))*(1.-smoothstep(2.16,2.85,h));
   tone*=1.-.87*deepShade*gallery;
   if(h<2.91 && depth>1.){
     float wall=depth<5.1?-2.56:depth<9.42?-4.59:2.56-.151*depth;
     float rightWall=4.85-max(depth-15.,0.)*.147;
     float d=min(abs(p.x-wall),abs(p.x-rightWall));
     float mask=smoothstep(1.12,1.7,depth)*(1.-smoothstep(36.,38.,depth));
     if(kind==3.){
       float shopCorner=length(max(vec2(abs(p.x)-1.74,abs(depth-9.25)-1.08),0.));
       float stepShade=length(max(vec2(abs(p.x+2.34)-.56,abs(depth-9.6)-1.71),0.));
       if(depth<11.7)d=abs(p.x-rightWall);
       d=min(d,min(shopCorner,stepShade));
       tone*=1.-mask*(.35*exp(-d*1.41)+.25*exp(-d*9.1));
     }else tone*=1.-mask*.44*exp(-max(0.,h)*3.);
   }
   tone*=1.-.33*exp(-max(h,0.)*3.6)*nearWall;
   if(kind==3.){
     float edge=min(shaft-.46,length(p-vec2(1.88,.785))-.2);
     tone*=1.-.55*exp(-max(0.,edge)*4.1);
   }
 }
 diffuseColor.rgb=tone*dent;
`
const light = `
 if(shine>0.){
  vec3 nk=normalize(normal*mat3(viewMatrix)),ek=normalize(vW-cameraPosition),rk=reflect(ek,nk);
  float fk=pow(1.-clamp(dot(-ek,nk),0.,1.),4.);
  float spec=max(0.,dot(rk,uSun));
  float rough=kind==3.?mix(28.,90.,uRain):46.;
  outgoingLight+=uSunlight*shine*pow(spec,rough)*(.06+.21*uRain)*smoothstep(.02,.28,reflectedLight.directDiffuse.g);
  // Half-neutral sky, so grey slate and iron do not turn navy in the shade.
  vec3 sk=skyTint(vec3(rk.x,abs(rk.y),rk.z));
  sk=mix(vec3(dot(sk,vec3(.3,.59,.11))),sk,.4);
  outgoingLight+=sk*shine*(.02+.16*fk)*(1.+1.6*uRain);
 }
 #ifdef MARKET_LIGHT_GRID
 if(uDusk>.07){
   // Lamp positions are indexed by surface location. Approaching a corner
   // never switches off the distant end of the passage.
   vec3 N=inverseTransformDirection(normal,viewMatrix);
   ivec2 cell=ivec2(clamp(floor((vW.xz-vec2(-74.,54.))*.5),vec2(0.),vec2(63.,27.)));
   float lit=0.;
   for(int i=0;i<8;i++){
     vec4 source=texelFetch(uCourtLights,ivec2(cell.x*8+i,cell.y),0);
     if(source.w==0.)break;
     vec3 L=source.xyz-vW;
     float d=dot(L,L);
     vec3 dir=L*inversesqrt(.001+d);
     float cosL=max(dot(N,dir),0.);
     float down=smoothstep(-.41,.93,dir.y);
     lit+=source.w*(.094+cosL)*(.49+down)*max(0.,1.-d/50.)/(.59+d);
   }
   // Recessed uplights graze the basalt and the flagstones.
   vec2 local=mat2(.16725,.98591,-.98591,.16725)*delta;
   vec3 dp=vec3(abs(local.x)-2.06,vW.y-1620.6,local.y-.4);
   float spread=.073+.13*max(dp.y,0.);
   lit+=2.25*exp(-dot(dp.xz,dp.xz)/spread)/(1.+dp.y*dp.y);
   vec3 wash=vec3(local.x-4.74,vW.y-1619.46,min(abs(local.y+4.905),abs(local.y+9.04)));
   lit+=1.87*exp(-dot(wash,wash)*4.7);
   vec3 spill=vec3(1.,.805,.625)*(2.86*lit/(1.+lit*1.13));
   if(vW.x < -10. && vW.x > -32.){
     // Deeper shadow above the timber arms and by the steps.
     float height=vW.y-1618.62;
     float above=smoothstep(2.43,5.82,height);
     spill*=.87-.57*above;
     if(kind==17. || kind==6.)spill*=.69;
   }
   outgoingLight+=diffuseColor.rgb*(spill+vec3(.047,.034,.023))*uDusk;
 }
 #endif
 outgoingLight+=emit;
 #ifndef MARKET_LIGHT_GRID
 // The lamps in the photographs are a warm white. The shared street lamp is
 // amber, so its colour is brought back here before it is added.
 diffuseColor.rgb*=mix(vec3(1.),vec3(.74,1.,1.62),uDusk)*(kind==11.?.2:kind==3.?.72:1.);
 #endif
`
// Static 2 m light cells keep the night market independent of the eight
// mobile road-light slots. One RGBA32F texel per nearby luminaire.
function lightCells(lamps){
  const values=new Float32Array(512*28*4)
  for(let j=0;j<28;j++)for(let i=0;i<64;i++){
    const x=-73+i*2,z=55+j*2,near=[]
    for(const {position:p,power=1} of lamps){
      const d=(p.x-x)**2+(p.z-z)**2
      if(d<80)near.push({d,p,power})
    }
    near.sort((a,b)=>a.d-b.d)
    near.slice(0,8).forEach(({p,power},n)=>values.set([p.x,p.y,p.z,power],(j*512+i*8+n)*4))
  }
  const t=new T.DataTexture(values,512,28,T.RGBAFormat,T.FloatType)
  t.needsUpdate=true
  return t
}
export function kitMaterial(signs,lamps=null) {
  return earth(
    'kit',
    {
      defines:lamps?'#define MARKET_LIGHT_GRID\n':'',
      vertexHead,
      vertex: 'vFinish=aFinish;vPaint=color;',
      head,
      color,
      normal: `
        mat3 TBN=surfaceFrame(normal,-vViewPosition,frameUV);
        normal=normalize(normal+TBN*vec3(bumps*(1.-smoothstep(23.,75.,away)),0.));
      `,
      light,
      metal: 'shine*.4',
    },
    { side: T.DoubleSide, vertexColors: false },
    { uSigns: { value: signs }, uCourtLights:{value:lamps?lightCells(lamps):null} }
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
          this.i.push(p - 1, id, p, p - 1, id - 1, id)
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
    // Masonry needs metres around the drum, other finishes count in turns.
    const turn = kind === K.rubble ? TAU * max(...rows.map((q) => q[0])) : 1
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
          (s / sides) * turn,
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
