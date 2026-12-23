import * as T from 'three'
import { rng } from '../core.mjs'
import { U } from '../light.mjs'
// Falling streaks in a box that wraps around the camera.
const N = 2600,
  S = 26
export class Rain {
  constructor(scene) {
    const p = new Float32Array(N * 6),
      r = rng(77)
    for (let i = 0; i < 4; i++) r()
    for (let i = 0; i < N; i++) {
      const x = r() * S,
        y = r() * S,
        z = r() * S
      p.set([x, y, z, x, y, z], i * 6)
    }
    const end = new Float32Array(N * 2).map((_, i) => i & 1),
      g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    g.setAttribute('aEnd', new T.BufferAttribute(end, 1))
    this.u = {
      eye: { value: new T.Vector3() },
      t: { value: 0 },
      amount: { value: 0 },
      dry: { value: 0 },
      uNight: U.uNight,
      uHorizon: U.uHorizon,
    }
    this.mesh = new T.LineSegments(
      g,
      new T.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute float aEnd;uniform vec3 eye;uniform float t;uniform float dry;varying float a;
        void main(){vec3 p=position;p+=vec3(-.9,-15.,-.4)*t*(.86+.28*fract(position.x*7.31));
         p=mod(p-eye,${S}.)-${S / 2}.+eye;float d=length(p-eye);
         a=(1.-aEnd*.85)*(1.-smoothstep(5.,${S / 2}.,d))*smoothstep(dry,dry+.8,d);
         p+=aEnd*vec3(.019,.27,.009);
         gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
        fragmentShader: `varying float a;uniform float amount;uniform vec3 uHorizon;uniform float uNight;
        void main(){gl_FragColor=vec4(uHorizon*(.62-.4*uNight)+.05,a*amount*.34);}`,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 12
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  // `dry` keeps drops out of the cabin.
  update(cam, t, amount, dry = 0.6) {
    this.mesh.visible = amount > 0.02
    this.u.eye.value.copy(cam.position)
    this.u.t.value = t % 600
    this.u.amount.value = amount
    this.u.dry.value = dry
  }
}
