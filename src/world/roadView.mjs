import * as T from 'three'
import { min, max, floor, clamp, hypot } from '../core.mjs'
import { ripple } from '../shower.mjs'
import { earth } from './shade.mjs'
import { houseShade } from './terrain.mjs'
const CHUNK = 640
// Draped carriageways. Each vertex carries its lateral position, distance
// along the road, half width and class; the lane paint is drawn per pixel.
const vertexHead = `
attribute vec4 aLane;
attribute vec2 aEnds;
varying vec4 vLane;
varying vec2 vEnds;
varying float vAway;
`
const head = ripple + `
varying vec4 vLane;
varying vec2 vEnds;
varying float vAway;
uniform sampler2D uRoadColor;
uniform sampler2D uRoadNormal;
uniform sampler2D uFineNormal;
uniform highp samplerCube uStreetCube;
uniform float uCapture;
uniform vec4 uCarOrigin;
uniform mat3 uCarFrame;
// Integrate a stripe across the pixel footprint, including subpixel lines.
float roadStripe(float x,float w,float aa){
 float a=max(.001,aa);
 return clamp((w-abs(x))/a+.5,0.,min(1.,2.*w/a));
}
`
const color = `
 float side=vLane.x,along=vLane.y,half_=vLane.z,kind=vLane.w;
 vec2 uvRoad=vec2(side,along);
 vec4 r0=texture2D(uNoise,vW.xz*.0093),r1=texture2D(uNoise,vW.xz*.068),r2=texture2D(uNoise,uvRoad*vec2(.215,.008));
 float nearRoad=1.-smoothstep(25.,105.,vAway);
 // The two scales of aggregate run in different directions to hide repetition.
 vec2 coarse=uvRoad*.245+.083*(r0.ra-.5);
 mat2 twist=mat2(.8,.6,-.6,.8);
 vec3 tar=texture2D(uRoadColor,coarse).rgb/vec3(.112,.1105,.098);
 vec3 grain=texture2D(uRoadNormal,coarse).xyz;
 vec3 grit=texture2D(uFineNormal,twist*uvRoad*.62).xyz;
 vec3 chips=texture2D(uGutter,vW.xz*.55).rgb/vec3(.084,.056,.038);
 vec3 slab=texture2D(uConcrete,vec2(along*.09,side*.11)).rgb/vec3(.179,.172,.126);
 float textureGrain=(grain.b-.77)*.37+(grit.b-.42)*.36+(r1.g-.5)*.19;
 float edge=half_-abs(side);
 float paved=1.-step(5.5,kind);
 float older=step(3.5,kind)*smoothstep(.36,.42,r0.a);
 float clear_=min(vEnds.x,vEnds.y);
 float junction=smoothstep(1.4,6.5,clear_);
 // Two tyre paths per lane, converging into one pair on narrow village roads.
 float laneAxis=half_*.5*(1.-step(2.5,kind));
 float wheel=abs(abs(abs(side)-laneAxis+(r0.r-.5)*.37)-.81);
 float polish=(1.-smoothstep(.075,.48,wheel))*(.5+.5*junction);
 float streaks=(r2.r-.5)*.54+(r2.a-.5)*.18;
 float patchy=smoothstep(.602,.633,r0.r*.49+r1.r*.36+r1.a*.15);
 vec3 asphalt=vec3(.063,.067,.073)*mix(vec3(1.),clamp(tar,.39,2.3),.18+.57*nearRoad);
 asphalt*=max(.42,1.+(r0.a-.5)*.49+nearRoad*(textureGrain+streaks-.23*polish)-.255*patchy);
 vec3 cement=vec3(.187,.181,.161)*slab*(.71+.44*r1.a)*(.86+.3*r0.r);
 vec3 dirt=vec3(.15,.108,.074)*mix(vec3(1.),chips,.5*nearRoad+.2)*(.72+.6*r1.a);
 vec3 lane=mix(dirt,mix(asphalt,cement,older),paved);
 float ragged=edge-.31*(r1.r-.42)-.12*r2.r-.08*(chips.r-.9);
 float dust=(1.-smoothstep(-.09,.52,ragged))*.86*junction;
 lane=mix(lane,vec3(.137,.104,.073)*(.65+.7*r1.a)*mix(vec3(1.),chips,nearRoad*.68),dust);
 // Worn white centre dashes, ochre edge lines and recessed reflectors.
 float acrossPx=fwidth(side),alongPx=fwidth(along);
 float period=kind<.5?9.:8.;
 float phase=mod(along,period);
 float dash=roadStripe(phase-period*.5,period*.223,alongPx);
 float gaps=roadStripe(phase-period*.105,.065,alongPx);
 float nick=(r1.g-.5)*.021+(grain.b-.8)*.013;
 float middle=roadStripe(side+nick,.073,acrossPx)*dash;
 float border=roadStripe(edge-.35+nick,.074,acrossPx)*(1.-step(.5,kind));
 float marked=(1.-step(1.5,kind))*smoothstep(4.,7.,clear_)*(1.-smoothstep(95.,260.,vAway));
 float wear=clamp(.83+textureGrain*.44-.37*smoothstep(.55,.74,r1.g)-.37*(1.-smoothstep(.22,.7,tar.g)),.18,.95);
 float paint=max(middle,border)*marked*wear;
 vec3 pigment=border>middle?vec3(.89,.465,.052):vec3(.76,.74,.665);
 lane=mix(lane,pigment,paint);
 float stud=roadStripe(side,.082,acrossPx)*gaps*marked;
 lane=mix(lane,vec3(.71,.65,.42),stud);
 // A thin film darkens porous tar. Pools collect in lower wheel tracks
 // and leave more aggregate exposed on steep stretches and at the crown.
 float basin=.55*r0.r+.35*r1.r+.1*r1.a+.067*polish-.075*textureGrain-.036*(tar.g-.96);
 float aaPool=clamp(fwidth(basin)*.4,.017,.065);
 float rainFilm=uRain*(.45+.43*smoothstep(.32,.62,basin)+.12*polish);
 float pool=uRain*paved*(1.-dust)*smoothstep(.584-aaPool,.607+aaPool,basin);
 diffuseColor.rgb=lane*(1.-rainFilm*(.52-.24*paint));
`
const normal = `
 vec3 up=normalize(normal*mat3(viewMatrix));
 pool*=smoothstep(.979,.999,up.y);
 vec2 microSlope=(grain.xy-.5)*.89+((grit.xy-.5)*twist)*.48;
 microSlope*=nearRoad*(1.-.43*paint)*(1.-.19*polish)*(1.-.42*older)*(1.-.92*pool);
 microSlope+=rainFilm*((r1.ag-.5)*.041+(r0.ra-.5)*.022);
 vec3 drops=vec3(0.);
 if(uShower>.01&&vAway<22.){
   drops=impact(uvRoad,3.068,uShower*(1.-smoothstep(7.,22.,vAway)));
   microSlope+=drops.xy*(.016+.087*pool);
 }
 // Orient the normal texture with the road around the bends.
 vec3 roadN=normalize(surfaceFrame(up,vW,uvRoad)*vec3(microSlope,1.));
 normal=normalize(mat3(viewMatrix)*roadN);
`
const light = `
 vec3 eyeR=normalize(cameraPosition-vW);
 vec3 refl=reflect(-eyeR,roadN);
 float fres=pow(1.-clamp(dot(eyeR,up),0.,1.),5.);
 float lit=clamp(reflectedLight.directDiffuse.g/max(.001,diffuseColor.g),0.,1.);
 float sheen=(1.-dust)*(.34+.66*paved);
 vec3 roadSky=skyTint(vec3(refl.x,abs(refl.y),refl.z))*.64;
 // Reuse the car's radiance probe. No extra scene pass, and the low
 // preset or a probe capture can fall back to the analytic sky.
 if(uRain>.01&&uCapture<.5&&vAway<90.){
   vec3 probe=textureLod(uStreetCube,refl,3.6-2.8*pool).rgb;
   float available=smoothstep(.0001,.003,dot(probe,vec3(1.)));
   roadSky=mix(roadSky,min(probe,vec3(4.)),available*(.48+.42*pool)*(1.-smoothstep(48.,90.,vAway)));
 }
 float strength=(.009+.045*fres)*(.8+.36*polish)+rainFilm*(.023+.21*fres)+pool*(.116+.46*fres);
 outgoingLight=mix(outgoingLight,roadSky,sheen*strength);
 float sunAngle=clamp(dot(refl,uSun),0.,1.);
 float glint=pow(sunAngle,26.)*.018+pow(sunAngle,154.+361.*pool)*(.026+.078*rainFilm+.38*pool);
 outgoingLight+=uSunlight*uSunPower*glint*lit*sheen*(1.-.67*uRain);
 outgoingLight+=drops.z*(.05+.26*pool)*uHorizon;
 if(uDusk>.09&&vAway<75.){
   float retro=mainBeams(vW)*beamsPower();
   outgoingLight+=retro*(led*paint*.16+vec3(2.8,2.2,1.21)*stud);
 }
 // Occlusion below the chassis and the four rubber contact patches.
 // Local height fades the effect when the suspension unloads or the car
 // clears the ground. Do not project onto a road on another terrace.
 vec3 carDelta=vW-uCarOrigin.xyz;
 if(uCapture<.5&&dot(carDelta,carDelta)<100.){
   vec3 localRoad=uCarFrame*carDelta;
   vec2 footprint=abs(localRoad.xz);
   float under=length(max(footprint-vec2(.64,1.89),vec2(0.)));
   float bodyShade=1.-smoothstep(.09,.74,under);
   vec2 axle=localRoad.z>0.?vec2(.928,1.38):vec2(.877,1.428);
   vec2 wdist=(footprint-axle)*vec2(5.4,3.9);
   float tyreShade=exp(-dot(wdist,wdist));
   float grounded=1.-smoothstep(.12,.57,abs(localRoad.y));
   outgoingLight*=1.-grounded*(.48*bodyShade+.39*tyreShade);
   // Tail lamp spill is diffuse on dry aggregate and view-dependent on water.
   if(uCarOrigin.w>.001&&localRoad.z>2.){
     vec3 lampDelta=vec3(.73,.78,2.3)-vec3(footprint.x,localRoad.y,localRoad.z);
     vec3 reflected=uCarFrame*refl;
     reflected.x*=sign(localRoad.x);
     float image=clamp(dot(reflected,normalize(lampDelta)),0.,1.);
     float attenuation=smoothstep(2.,2.46,localRoad.z)*(1.-smoothstep(5.,9.8,localRoad.z))
          *(1.-smoothstep(.35,1.6,abs(localRoad.y)))/(.56+dot(lampDelta,lampDelta));
     float spec=rainFilm*(.58+pool*1.1)*pow(image,21.+69.*pool);
     outgoingLight+=vec3(1.,.014,.004)*uCarOrigin.w*attenuation*(.062+.12*uNight+spec);
   }
 }
`
export function roadViews(net, ground) {
  const group = new T.Group()
  group.name = 'Roads'
  const origin = new T.Vector4(0, -15000, 0, 0)
  const frame = new T.Matrix3()
  const rotation = new T.Matrix4()
  group.vehicle = (car, red) => {
    const p = car.position
    // The existing lamps use linear red values 0.3 (off) to 6.9 (braking).
    origin.set(p.x, p.y, p.z, clamp((red - 0.3) / 6.6))
    frame.setFromMatrix4(rotation.makeRotationFromQuaternion(car.quaternion)).transpose()
  }
  const material = earth(
    'road',
    {
      vertexHead,
      vertex: 'vLane=aLane;vEnds=aEnds;',
      // Shift only the depth, so far roads win over the simplified terrain.
      project: `
       vAway=length(mvPosition.xyz);
       vec4 closer=mvPosition;closer.xyz*=1.-min(.016,vAway*.00003);
       gl_Position=projectionMatrix*closer;`,
      head,
      color,
      normal,
      light,
      metal: '.22*rainFilm+.57*pool',
      shade: houseShade,
    },
    {},
    { uCarOrigin: { value: origin }, uCarFrame: { value: frame } }
  )
  const cells = new Map()
  const cell = (x, z) => {
    const k = floor(x / CHUNK) + ':' + floor(z / CHUNK)
    if (!cells.has(k)) cells.set(k, { p: [], n: [], a: [], e: [], i: [], far: [] })
    return cells.get(k)
  }
  const { x, y, z, s } = net
  for (const e of net.edges) {
    // Major roads lie a touch higher where two strips overlap.
    const lift = 0.035 - e.cls * 0.004 + (e.id % 4) * 0.0012
    for (let from = e.from; from < e.to; from += 48) {
      const to = min(e.to, from + 48),
        c = cell(x[from], z[from])
      for (let i = from; i <= to; i++) {
        const a = max(e.from, i - 1),
          b = min(e.to, i + 1)
        let dx = x[b] - x[a],
          dz = z[b] - z[a]
        const l = hypot(dx, dz) || 1
        dx /= l
        dz /= l
        const grade = (y[b] - y[a]) / l
        const u0 = x[i] - x[a],
          v0 = z[i] - z[a],
          l0 = hypot(u0, v0)
        // Keep the width constant round a bend.
        const miter = l0 > 0.01 ? clamp((u0 * dx + v0 * dz) / l0, 0.72, 1) : 1
        const first = c.p.length / 3,
          h = e.half
        for (const [o, dy] of [
          [-h - 0.55, -0.4],
          [-h, 0],
          [0, 0.02],
          [h, 0],
          [h + 0.55, -0.4],
        ]) {
          const w = o / miter
          c.p.push(x[i] - dz * w, y[i] + lift + dy, z[i] + dx * w)
          c.n.push(-dx * grade, 1, -dz * grade)
          c.a.push(o, s[i], h, e.cls)
          c.e.push(
            net.nodes[e.a].links.length > 1 ? s[i] : 99,
            net.nodes[e.b].links.length > 1 ? e.length - s[i] : 99
          )
        }
        if (i > from)
          for (let q = 0; q < 4; q++) {
            const k = first + q
            c.i.push(k - 5, k - 4, k, k - 4, k + 1, k)
            // Far away the carriageway is one flat strip between its edges.
            if (q === 1) c.far.push(k - 5, k - 3, k, k - 3, k + 2, k)
          }
      }
    }
  }
  for (const c of cells.values()) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(c.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(c.n, 3))
    g.setAttribute('aLane', new T.Float32BufferAttribute(c.a, 4))
    g.setAttribute('aEnds', new T.Float32BufferAttribute(c.e, 2))
    g.setIndex(c.i)
    g.computeBoundingSphere()
    const m = new T.Mesh(g, material)
    m.receiveShadow = true
    m.userData.near = g.index
    m.userData.far = new T.BufferAttribute(new Uint32Array(c.far), 1)
    group.add(m)
  }
  group.thin = (eye, reach = 420) => {
    for (const m of group.children) {
      const b = m.geometry.boundingSphere,
        index = b.center.distanceTo(eye) - b.radius > reach ? m.userData.far : m.userData.near
      if (m.geometry.index !== index) m.geometry.setIndex(index)
    }
  }
  return group
}
