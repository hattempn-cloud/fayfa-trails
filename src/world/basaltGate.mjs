import { C, rng, sin, cos, TAU, PI, hypot } from '../core.mjs'
import { A, gatePoint, gateYaw } from './bazaarPlan.mjs'
import { K } from './kit.mjs'
export function paintPlaque(g) {}
export function basaltGate(m) {
  const k=m.k.frame(gatePoint(0,0)[0],A,gatePoint(0,0)[1],gateYaw)
  for(const e of [-1,1])m.solids.disc(...gatePoint(e*2.06,0),.48,A-.2,A+4.56)
}
