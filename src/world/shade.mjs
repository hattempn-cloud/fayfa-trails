import * as T from 'three'
import { uniforms as U, worldCode, worldShade } from '../light.mjs'
import { surfaceDefs } from '../patina.mjs'
// Materials of the open world. All of them share the air, the ridge shadows
// and the night lamps with the vehicles; each adds its own surface code.
export { U }
const lamps = 'outgoingLight+=lampDiffuse(vW,inverseTransformDirection(normal,viewMatrix),diffuseColor.rgb,'
export function earth(name, code = {}, opt = {}, uniforms = {}) {
  const m = new T.MeshLambertMaterial({ vertexColors: false, ...opt })
  const defines = code.defines ?? ''
  m.customProgramCacheKey = () => 'EARTH' + name + defines
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, uniforms)
    sh.vertexShader =
      defines +
      'varying vec3 vW;\n' +
      (code.vertexHead ?? '') +
      sh.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\n' + (code.normalVertex ?? '')
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (code.vertex ?? ''))
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
           vW=(modelMatrix*vec4(transformed,1.)).xyz;
           #ifdef USE_INSTANCING
            vW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
           #endif
           ` + (code.project ?? '')
        )
    sh.fragmentShader =
      defines +
      'varying vec3 vW;\n' +
      worldCode +
      surfaceDefs +
      (code.head ?? '') +
      sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + (code.color ?? ''))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (code.normal ?? ''))
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + worldShade + (code.shade ?? ''))
        .replace(
          '#include <opaque_fragment>',
          (code.light ?? '') +
            '\n' +
            lamps +
            (code.metal ?? '.0') +
            ');\noutgoingLight=haze(outgoingLight,vW);\n#include <opaque_fragment>'
        )
  }
  return m
}
