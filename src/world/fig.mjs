import * as T from 'three'
import { V, C, TAU, rng } from '../core.mjs'
import { maps } from '../materials.mjs'
import { models } from '../branches.mjs'
import { lam } from '../light.mjs'
import { earth } from './shade.mjs'
import { tree } from './bazaarPlan.mjs'
import { sculptGeometry, scaled, unpack } from './sculpted.mjs'
import { talqah } from '../../assets/blender/talqah.mjs'
// The old fig (Ficus vasta, talqah), sculpted in blender/talqah.py. Fused
// stems start at the passage, pass the opening in the cafe roof and carry a
// wide crown above it. Its true dimensions are not documented.
function bark() {
  return earth(
    'talqah',
    {
      head: 'uniform sampler2D uFigN;\n',
      // The baked map holds the forms; scanned rock adds grain at arm's length.
      color: `
 vec3 figN=texture2D(uFigN,vMapUv).xyz*2.-1.;
 float figNear=1.-smoothstep(3.,16.,length(cameraPosition-vW));
 if(figNear>.01){
  vec3 grain=blendAxes(uRock,vW*vec3(1.35,.52,1.35),normalize(figN))/vec3(.097,.069,.0437);
  float g=dot(grain,vec3(.34));
  diffuseColor.rgb*=mix(1.,.62+.42*g,.62*figNear);
 }
 diffuseColor.rgb*=1.-.3*uRain;
`,
      normal: 'normal=normalize(mat3(viewMatrix)*figN);',
    },
    { map: maps.talqah },
    { uFigN: { value: maps.talqahN } }
  )
}
function twigs(geo) {
  const p = scaled(unpack(talqah.twigs, Int16Array), talqah.unit),
    i = unpack(talqah.twigIndices, Uint16Array),
    old = geo.attributes.position.array,
    uv = geo.attributes.uv.array,
    first = old.length / 3,
    n = p.length / 3
  const g = new T.BufferGeometry(),
    tex = new Float32Array(uv.length + n * 2)
  tex.set(uv)
  // One texel of plain bark is enough inside the foliage.
  for (let k = 0; k < n; k++) tex.set([uv[0], uv[1]], uv.length + k * 2)
  g.setAttribute('position', new T.Float32BufferAttribute([...old, ...p], 3))
  g.setAttribute('uv', new T.BufferAttribute(tex, 2))
  g.setIndex([...geo.index.array, ...Array.from(i, (v) => v + first)])
  g.computeVertexNormals()
  return g
}
// `court` holds the leaf sprays of the small courtyard tree: x, y, z, width.
export function plantFig(group, court = []) {
  const { x, y, z } = tree.base,
    r = rng(3331)
  for (let i = 0; i < 6; i++) r()
  const trunk = new T.Mesh(twigs(sculptGeometry(talqah)), bark())
  trunk.name = 'Talqah'
  trunk.position.set(x, y, z)
  trunk.castShadow = trunk.receiveShadow = true
  group.add(trunk)
  const kind = models()[0],
    leaves = lam('herb', { map: maps.leaves0, side: T.DoubleSide, alphaTest: 0.27 })
  leaves.shadowSide = T.DoubleSide
  // Broad sprays at the ends of the limbs, with a few smaller ones between.
  const sprays = talqah.ends.filter(([, , , s], i) => s > 0.65 || i % 7 === 0)
  const crown = new T.InstancedMesh(kind.branches, leaves, sprays.length + court.length),
    m = new T.Matrix4(),
    e = new T.Euler(),
    q = new T.Quaternion(),
    tint = C(0xb2bf8e),
    dry = C(0xc9c48a)
  sprays.forEach(([px, py, pz, s], i) => {
    const w = (3.7 + r() * 1.3) * s,
      h = (2.7 + r() * 0.8) * s
    m.compose(
      V(x + px, y + py - h * 0.5, z + pz),
      q.setFromEuler(e.set((r() - 0.5) * 0.34, r() * TAU, (r() - 0.5) * 0.34)),
      V(w, h, w)
    )
    crown.setMatrixAt(i, m)
    crown.setColorAt(i, tint.clone().lerp(dry, r() * 0.45).multiplyScalar(0.74 + r() * 0.42))
  })
  court.forEach(([px, py, pz, w], i) => {
    m.compose(
      V(px, py - w * 0.54, pz),
      q.setFromEuler(e.set((r() - 0.5) * 0.3, r() * TAU, (r() - 0.5) * 0.3)),
      V(w, w * 0.87, w)
    )
    crown.setMatrixAt(sprays.length + i, m)
    crown.setColorAt(sprays.length + i, tint.clone().multiplyScalar(0.76 + r() * 0.36))
  })
  crown.name = 'Talqah crown'
  crown.castShadow = crown.receiveShadow = true
  crown.computeBoundingSphere()
  group.add(crown)
  return crown
}
