import * as T from 'three'
import { max, clamp, abs, obj, V } from '../core.mjs'
import { uniforms as U } from '../light.mjs'
import { throughGlass } from '../window.mjs'
// Post processing for the open world: contact shading, bloom, a filmic
// response and a light grade. Kept separate from the race pipeline, which
// carries passes that only make sense around the circuit.
const uni = (value) => ({ value })
const vert = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
const pass = (fragmentShader, uniforms, extra = {}) =>
  new T.ShaderMaterial({
    vertexShader: vert,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    ...extra,
  })
const depthRead = `
uniform highp sampler2D zBuffer;
uniform vec2 clip;
uniform vec4 frustum;
float metres(vec2 uv){float z=texture2D(zBuffer,uv).r;return clip.x*clip.y/(clip.y*(1.-z)+clip.x*z);}
vec3 eyeAt(vec2 uv){return vec3((2.*uv-1.+frustum.zw)*frustum.xy,-1.)*metres(uv);}
float rand(vec2 n){return fract(52.982*fract(dot(n,vec2(.06711,.005837))));}
`
const shadeFrag =
  depthRead +
  `
varying vec2 vUv;
uniform vec2 px;
uniform int taps;
void main(){
 vec3 c=eyeAt(vUv);
 float dist=-c.z;
 if(dist>420.){gl_FragColor=vec4(1.,1.,0.,1.);return;}
 vec3 r=eyeAt(vUv+vec2(px.x,0.))-c,l=c-eyeAt(vUv-vec2(px.x,0.));
 vec3 u=eyeAt(vUv+vec2(0.,px.y))-c,d=c-eyeAt(vUv-vec2(0.,px.y));
 vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
 float radius=.55+dist*.035;
 vec2 reach=min(vec2(.11),vec2(radius)/(dist*frustum.xy*2.));
 float j=rand(gl_FragCoord.xy),a=j*6.283;
 vec2 v=vec2(cos(a),sin(a));
 float sum=0.;
 for(int i=0;i<14;i++){
  if(i>=taps)break;
  v=mat2(-.7374,.6755,-.6755,-.7374)*v;
  float s=(float(i)+.3+.7*j)/float(taps);
  vec3 q=eyeAt(vUv+v*reach*s+v*px)-c;
  float m=length(q);
  sum+=max(0.,dot(N,q)/max(m,.001)-.1-.0006*dist)*(1.-smoothstep(radius*.45,radius*1.35,m));
 }
 float ao=1.-min(.79,sum/float(taps)*2.85);
 gl_FragColor=vec4(mix(ao,1.,smoothstep(240.,420.,dist)),min(1.,dist/420.),0.,1.);
}`
const downFrag = `
varying vec2 vUv;uniform sampler2D src;uniform vec2 px;uniform float first;
void main(){
 vec3 c=texture2D(src,vUv+px*vec2(-1.,-1.)).rgb+texture2D(src,vUv+px*vec2(1.,-1.)).rgb
  +texture2D(src,vUv+px*vec2(-1.,1.)).rgb+texture2D(src,vUv+px*vec2(1.,1.)).rgb;
 c*=.25;
 float l=max(c.r,max(c.g,c.b));
 c*=mix(1.,smoothstep(.9,2.1,l),first);
 gl_FragColor=vec4(min(c,vec3(9.)),1.);
}`
const upFrag = `
varying vec2 vUv;uniform sampler2D src;uniform vec2 px;
void main(){
 vec3 c=texture2D(src,vUv).rgb*4.;
 c+=(texture2D(src,vUv+vec2(px.x,0.)).rgb+texture2D(src,vUv-vec2(px.x,0.)).rgb+texture2D(src,vUv+vec2(0.,px.y)).rgb+texture2D(src,vUv-vec2(0.,px.y)).rgb)*2.;
 c+=texture2D(src,vUv+px).rgb+texture2D(src,vUv-px).rgb+texture2D(src,vUv+vec2(px.x,-px.y)).rgb+texture2D(src,vUv+vec2(-px.x,px.y)).rgb;
 gl_FragColor=vec4(c/16.*.72,1.);
}`
const finalFrag =
  depthRead +
  `
varying vec2 vUv;
uniform sampler2D src;uniform sampler2D glow;uniform sampler2D shade;
uniform vec2 shadePx;uniform float useShade;uniform float useGlow;uniform float exposure;
uniform float uNight;uniform float uDusk;uniform vec3 uSunlight;uniform vec3 sunPos;uniform float aspect;
uniform float uClock;uniform float fade;
uniform float uRain;uniform vec3 uSun;uniform mat4 viewToWorld;
vec3 rayAt(vec2 uv){return vec3((2.*uv-1.+frustum.zw)*frustum.xy,-1.);}
${throughGlass}
vec3 film(vec3 v){v=max(vec3(0.),v-.004);return clamp((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14),0.,1.);}
void main(){
 vec3 c=texture2D(src,vUv).rgb;
 if(uSeat>.5&&uRain>.01)lens(c,vUv);
 if(useShade>.5){
  float z=min(1.,metres(vUv)/420.),sum=0.,w=0.;
  for(int i=0;i<9;i++){
   vec2 o=vec2(float(i%3)-1.,float(i/3)-1.)*shadePx;
   vec2 s=texture2D(shade,vUv+o).rg;
   float k=1./(.004+abs(s.g-z)/max(z,.004));
   sum+=s.r*k;w+=k;
  }
  c*=mix(1.,sum/w,.91-.34*uNight);
 }
 if(useGlow>.5)c+=texture2D(glow,vUv).rgb*(.19+.11*uDusk);
 if(sunPos.z>0.){
  vec2 q=(sunPos.xy-vUv)*vec2(aspect,1.);
  c+=uSunlight*sunPos.z*(.10*pow(max(0.,1.-length(q)*1.15),3.));
 }
 vec2 off=vUv-.5;
 c*=1.-dot(off,off)*.39;
 // Roll the specular peaks toward white while preserving colour in the sky.
 float peak=max(c.r,max(c.g,c.b));
 c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),.22*smoothstep(1.6,5.,peak));
 c=film(c*exposure);
 c=pow(c,vec3(.4545));
 float l=dot(c,vec3(.24,.66,.1));
 c=mix(vec3(l),c,1.07-.08*uNight);
 c+=vec3(-.005,.011,.022)*(1.-l)+vec3(.014,.003,-.009)*l;
 c+=(rand(gl_FragCoord.xy+fract(uClock)*91.)-.5)*.0039;
 gl_FragColor=vec4(c*fade,1.);
}`
export class Lens {
  constructor(renderer) {
    this.r = renderer
    this.scene = new T.Scene()
    this.cam = new T.Camera()
    this.quad = obj(this.scene, new T.PlaneGeometry(2, 2), null, 0, 0, 0, false)
    this.quad.frustumCulled = false
    const view = (this.view = {
      zBuffer: uni(null),
      clip: uni(new T.Vector2()),
      frustum: uni(new T.Vector4()),
    })
    const px = uni(new T.Vector2()),
      src = uni(null)
    this.shade = pass(shadeFrag, {
      ...view,
      px: uni(new T.Vector2()),
      taps: uni(8),
    })
    this.down = pass(downFrag, { src, px, first: uni(0) })
    this.up = pass(upFrag, { src, px }, { blending: T.AdditiveBlending, transparent: true })
    this.final = pass(finalFrag, {
      ...view,
      src: uni(null),
      glow: uni(null),
      shade: uni(null),
      shadePx: uni(new T.Vector2()),
      useShade: uni(1),
      useGlow: uni(1),
      exposure: uni(1),
      uNight: U.uNight,
      uDusk: U.uDusk,
      uSunlight: U.uSunlight,
      uClock: U.uClock,
      uGlassOrigin: U.uGlassOrigin,
      uGlassRay: U.uGlassRay,
      uDrops: U.uDrops,
      uNoise: U.uNoise,
      uSpatter: U.uSpatter,
      uRain: U.uRain,
      uSun: U.uSun,
      uSeat: U.uSeat,
      viewToWorld: uni(new T.Matrix4()),
      sunPos: uni(V()),
      aspect: uni(1),
      fade: uni(1),
    })
    this.hdr = renderer.extensions.has('EXT_color_buffer_float')
    this.targets = []
  }
  size(w, h, { samples = 2, taps = 8, bloom = true } = {}) {
    const key = [w, h, samples, taps, bloom].join()
    if (this.key === key) return
    this.key = key
    this.taps = taps
    this.bloom = bloom
    for (const t of this.targets) t.dispose()
    this.r.setSize(w, h, false)
    U.uScreenHeight.value = h
    const type = this.hdr ? T.HalfFloatType : T.UnsignedByteType
    const rt = (div, opt = {}) =>
      new T.WebGLRenderTarget(max(2, (w / div) | 0), max(2, (h / div) | 0), {
        depthBuffer: false,
        type,
        ...opt,
      })
    this.main = rt(1, { depthBuffer: true, samples })
    this.main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType)
    this.targets = [this.main]
    this.ao = null
    if (taps) this.targets.push((this.ao = rt(2, { type: T.UnsignedByteType })))
    this.chain = bloom ? [2, 4, 8, 16, 32].map((d) => rt(d)) : []
    this.targets.push(...this.chain)
    this.final.uniforms.aspect.value = w / h
  }
  run(mat, target, clear = true) {
    this.quad.material = mat
    this.r.setRenderTarget(target)
    const auto = this.r.autoClear
    this.r.autoClear = clear
    this.r.render(this.scene, this.cam)
    this.r.autoClear = auto
  }
  draw(scene, cam) {
    const r = this.r
    r.setRenderTarget(this.main)
    r.render(scene, cam)
    const calls = r.info.render.calls,
      triangles = r.info.render.triangles
    const pe = cam.projectionMatrix.elements,
      v = this.view
    v.zBuffer.value = this.main.depthTexture
    v.clip.value.set(cam.near, cam.far)
    v.frustum.value.set(1 / pe[0], 1 / pe[5], pe[8], pe[9])
    const f = this.final.uniforms
    f.viewToWorld.value.copy(cam.matrixWorld)
    if (this.ao) {
      this.shade.uniforms.px.value.set(1 / this.main.width, 1 / this.main.height)
      this.shade.uniforms.taps.value = this.taps
      this.run(this.shade, this.ao)
      f.shade.value = this.ao.texture
      f.shadePx.value.set(1 / this.ao.width, 1 / this.ao.height)
    }
    f.useShade.value = +!!this.ao
    if (this.bloom) {
      let from = this.main
      const u = this.down.uniforms
      for (const [i, t] of this.chain.entries()) {
        u.src.value = from.texture
        u.px.value.set(0.5 / from.width, 0.5 / from.height)
        u.first.value = +!i
        this.run(this.down, t)
        from = t
      }
      for (let i = this.chain.length - 1; i > 0; i--) {
        const t = this.chain[i]
        u.src.value = t.texture
        u.px.value.set(1 / t.width, 1 / t.height)
        this.run(this.up, this.chain[i - 1], false)
      }
      f.glow.value = this.chain[0].texture
    }
    f.useGlow.value = +this.bloom
    f.src.value = this.main.texture
    const p = f.sunPos.value.copy(U.uSun.value).multiplyScalar(1000).add(cam.position).project(cam)
    const ahead = p.z < 1
    p.set(
      p.x * 0.5 + 0.5,
      p.y * 0.5 + 0.5,
      ahead ? (1 - U.uRain.value) * (1 - U.uNight.value) * clamp(1.6 - max(abs(p.x), abs(p.y))) : 0
    )
    this.run(this.final, null)
    this.calls = calls
    this.triangles = triangles
  }
}
