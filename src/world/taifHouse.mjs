import { cos, sin, PI, rng } from '../core.mjs'
import { K } from './kit.mjs'
import { taif } from './bazaarPlan.mjs'

// A local interpretation of the old three-storey house in the market.
// The first face looks into the open court. The second follows the path
// past the exposed masonry, ladder recess and whitewashed door.
export function taifHouse(m) {
  const { x, y, z, w, d, yaw } = taif
  const k = m.k, random = rng(41291)
  const plaster = 0x695847, white = 0xe2d8c4, stone = 0x67655f, dark = 0x28221d
  const timber = 0x69452c, bronze = 0x533b26, iron = 0x372d28
  const slate = [0x565552, 0x494846, 0x655f55, 0x656364, 0x5c5750]
  const lime = [0xded8c8, 0xf5ebdd, 0xc7bca6, 0xe9decd]
  const pick = a => a[Math.floor(random() * a.length)]
  const bottom = -6.2, deck = 8.66, top = 9.18
  const inset = h => .139 + Math.max(0, h) * .017
  m.solids.box(x, z, w/2, d/2, yaw, y+bottom, y+top+.075)

  for (let face = 0; face < 4; face++) {
    const turn = yaw + face * PI/2
    k.frame(x, y, z, turn)
    const width = (face % 2 ? d : w)/2, depth = (face % 2 ? w : d)/2
    const front = h => depth - inset(h)
    const pt = (u, h, relief = 0) => [u, h, front(h) + relief]
    // Continuous metric UVs on every section keep the patches of broken
    // plaster contiguous across the cut-outs, including at the corners.
    const sheet = (points, tone, finish) =>
      k.quad(...points, tone, finish, points.map(([u,h]) => [u+face*6.67,h]))
    function wall(lo, hi, left, right, tone = plaster, finish = K.aged) {
      if (hi <= lo) return
      const a = h => left ?? inset(h)-width
      const b = h => right ?? width-inset(h)
      sheet([pt(a(lo),lo), pt(b(lo),lo), pt(b(hi),hi), pt(a(hi),hi)], tone, finish)
    }
    // Projecting stones have broken outlines, dusty upper faces and dark
    // undersides. Each is anchored in the wall instead of floating on it.
    function flake(u, h, span, rise, reach, tint, kind = K.rubble) {
      const l=u-span/2, r=u+span/2, tilt=(random()-.5)*rise*.27
      const raw = [[l,h+.14*rise],[l+span*.14,h],[r,h+rise*.09+tilt],
        [r,h+rise*.84+tilt],[r-.19*span,h+rise+tilt],[l,h+rise*.94]]
      const facePts=raw.map(([a,b])=>pt(a,b,reach))
      const inner=raw.map(([a,b])=>pt(a,b,-.02))
      sheet([facePts[0],facePts[1],facePts[2],facePts[3]],tint,kind)
      sheet([facePts[0],facePts[3],facePts[4],facePts[5]],tint,kind)
      for(let i=0;i<6;i++){
        const j=(i+1)%6
        k.quad(inner[i],inner[j],facePts[j],facePts[i],tint,kind)
      }
    }
    function opening(u, h, span, rise, recess, taper) {
      const l=u-span/2, r=u+span/2, z0=front(h)-recess, b=h+rise
      const outside=[pt(l,h),pt(r,h),pt(r,b),pt(l,b)]
      const inside=[[l+taper,h,z0],[r-taper,h,z0],[r-taper,b,z0],[l+taper,b,z0]]
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        k.quad(outside[i],outside[j],inside[j],inside[i],
          [0x897763,0x69594b,0x332c24,0x5b4a3d][i],K.rubble)
      }
      k.quad(...inside,0x150f0c,K.plaster)
      return z0
    }
    function brow(u,h,w) {
      // A miniature inverted U of hand-set light stones, above a timber lintel.
      const s=w+.204, reach=.092+random()*.024
      k.box(u,h+.014,front(h)-.025,s,.106,.189,0x604b3b,K.bark,{skip:'u'})
      flake(u,h+.288,s+.054,.142,reach,0x837764)
      for(const side of [-1,1]){
        const a=u+side*(s-.073)/2
        flake(a,h+.142,.157,.189,reach,0x85705c)
        for(let i=0;i<3;i++)
          flake(a+(random()-.5)*.029,h+.145+i*.058,.146,.056,reach+.016,pick(lime),K.plaster)
      }
      for(let row=0;row<2;row++){
        const n=5+row
        for(let i=0;i<n;i++){
          const x=u+s*((i+.5)/n-.5)
          flake(x,h+.313+row*.061,s/n*.979,.059,reach+.018+random()*.009,pick(lime),K.plaster)
        }
      }
    }
    function window(u,h,span,rise,level,column) {
      const l=u-span/2,r=u+span/2,b=h+rise
      if(face===0 || (face===2 && column===0)) {
        // A broad hand-applied lime patch surrounds each narrow opening.
        const margin=.566+random()*.074, foot=h-.369, cap=b+.246
        const a=l-margin, c=r+margin*.94
        const q=(x,y)=>pt(x,y,.012)
        const wash = (p) => sheet(p,0xe4dcc9,K.plaster)
        wash([q(a,foot+.036),q(c,foot),q(c-.018,h),q(a+.02,h)])
        wash([q(a+.02,h),q(l,h),q(l,b),q(a-.03,b)])
        wash([q(r,h),q(c-.018,h),q(c+.02,b),q(r,b)])
        wash([q(a-.03,b),q(c+.02,b),q(c-.088,cap-.024),q(a+.051,cap)])
        // Stepped limewash crown between the two little stone piers.
        wash([q(u-.203,cap-.017),q(u+.199,cap-.028),q(u+.195,b+.36),q(u-.212,b+.353)])
      }
      const z0=opening(u,h,span,rise,.322,.052)
      brow(u,b,span)
      flake(u,h-.068,span+.166,.068,.067,0x99866f)
      for(const e of [-1,1])
        k.box(u+e*(span/2-.074),h,z0+.03,.049,rise,.058,timber,K.wood)
      if(level>0 && face!==0 && (face+column+level)%3===0) {
        for(let i=0;i<4;i++){
          const a=u+(i-1.5)*(span-.178)/4
          k.box(a,h+.009,z0+.036,(span-.189)/4,rise-.04,.038,
            i%2?0x64432d:0x563422,K.wood,{s:i*.88})
        }
        for(const j of [.16,.75]){
          k.box(u,h+rise*j,z0+.068,span-.18,.029,.021,iron,K.iron)
          for(const e of [-1,1])
            k.rod([u+e*.121,h+rise*j+.016,z0+.073],[u+e*.121,h+rise*j+.016,z0+.092],.012,bronze,K.iron,5)
        }
      } else {
        // The lower windows have dark forged bars. Little diamond grilles
        // keep the upper ones open to the air.
        for(let i=-2;i<=2;i++){
          const a=u+i*(span-.138)/6
          k.rod([a,h,z0+.191],[a,b,z0+.191],.015,iron,K.iron,6)
        }
        if(level>0 && face!==0) {
          const t=(span-.14)/6
          for(let row=0;row<3;row++)for(let i=-3;i<3;i++){
            const hh=h+rise*row/3
            k.rod([u+i*t,hh+(i&1)*rise/3,z0+.109],
              [u+(i+1)*t,hh+((i+1)&1)*rise/3,z0+.109],.009,bronze,K.iron,4)
          }
        }
      }
    }
    function door(u) {
      const half=.606, h=2.065
      const p=opening(u,0,half*2,h,.321,.054)
      // White rounded returns with larger projecting blocks at the hinges.
      for(const e of [-1,1]) {
        const edge=u+e*(half+.102)
        k.box(edge,0,front(0)-.018,.214,h+.134,.14,white,K.plaster)
        k.box(u+e*.528,0,p+.07,.077,h,.134,dark,K.wood)
        for(const a of [.29,1.293,1.878])
          flake(edge+e*.052,a,.287,.126,.111,0xf3ece1,K.plaster)
      }
      flake(u,h+.011,1.743,.214,.116,white,K.plaster)
      k.rod([u-.62,h-.06,p+.089],[u+.62,h-.06,p+.089],.09,timber,K.bark,9)
      for(let j=0;j<8;j++)
        k.box(u+(j-3.5)*.124,.009,p+.042,.122,1.959,.071,
          j%2?0x643c22:0x562f1a,K.wood,{s:j*.201})
      for(const level of [.198,.931,1.657]){
        k.box(u,level,p+.093,.957,.093,.037,0x3d2a1e,K.wood)
        for(let i=-2;i<=2;i++)
          k.rod([u+i*.183,level+.05,p+.101],[u+i*.183,level+.05,p+.13],.016,bronze,K.iron,6)
      }
      const loop=[]
      for(let i=0;i<=12;i++)
        loop.push([u-.218+.063*cos(i*PI/6),.913+.082*sin(i*PI/6),p+.14,.011])
      k.tube(loop,0xab7943,K.iron,6)
      k.box(u-.218,.983,p+.137,.043,.038,.067,bronze,K.iron)
    }
    function lamp(u,h) {
      // A rope-wrapped shade on a short weathered peg.
      const f=front(h)+.052
      k.rod([u,h+.386,f-.162],[u,h+.386,f+.071],.041,timber,K.bark,8)
      k.rod([u,h+.18,f-.122],[u,h+.386,f+.015],.027,timber,K.bark,7)
      k.rod([u,h+.186,f],[u,h+.386,f],.01,iron,K.iron)
      k.lathe(u,h,f,[[.106,0],[.114,.029],[.094,.106],[.027,.193],[.022,.219]],0xdca165,K.weave,12)
      k.lathe(u,h,f,[[.001,-.017],[.047,.004],[.036,.065]],0xffcb77,K.glow,8)
      m.lamp(x+cos(turn)*u+sin(turn)*f,y+h,z-sin(turn)*u+cos(turn)*f)
    }

    // Lay whole wall sections around the apertures, with no coplanar
    // window decals. The narrow cleft at the turn contains rough slab rungs.
    const cut=face===1, gapL=-2.445, gapR=-1.757
    wall(bottom,-.8,null,null,stone,K.rubble)
    wall(-.8,0,null,null)
    if(cut){
      wall(0,top,null,gapL)
      wall(0,1.267,gapL,gapR)
      wall(8.03,top,gapL,gapR)
      opening((gapL+gapR)/2,1.267,gapR-gapL,6.763,.62,.043)
      for(let i=0;i<13;i++){
        const h=1.427+i*.51, rise=.092+random()*.053
        const u=(gapL+gapR)/2
        k.box(u,h,front(h)-.204,.722,rise,.426,pick(slate),K.basalt,{skip:'u',s:i*.571})
        flake(u,h-.006,.705,rise+.01,.026+random()*.047,pick(slate),K.basalt)
      }
    }
    const boundary=cut?gapR:null
    const centres = cut ? [-.478,1.443] : face===0 ? [-1.122,1.17] : [-1.21,1.11]
    let last=0
    for(let level=0;level<3;level++){
      const h=1.731+2.68*level, rise=level===0?.777:.685
      const occupied=(cut || face===3) && level===0
      if(occupied){
        const u=centres[0]
        wall(0,2.065,boundary,u-.606)
        wall(0,2.065,u+.606,null)
        door(u)
        lamp(u+.969,2.21)
        last=2.065
        continue
      }
      wall(last,h,boundary,null)
      let start=boundary
      for(const [i,u] of centres.entries()){
        const span=(level===0?.543:.514)+random()*.049
        wall(h,h+rise,start,u-span/2)
        window(u,h,span,rise,level,i)
        start=u+span/2
      }
      wall(h,h+rise,start,null)
      last=h+rise
    }
    wall(last,top-.28,boundary,null)
    wall(top-.28,top,boundary,null,0xb9a991,K.plaster)
    

    // Slate exposed from under the render in broken, staggered courses.
    for(const e of [-1,1]){
      if(cut && e===-1)continue
      const low=face===0?.49:.43
      const rows=face===0?65:36
      for(let row=0;row<rows;row++){
        const h=low+row*.128
        if(random()<.17)continue
        const span=.34+random()*.385+.166*sin(row*.677)
        const u=e*(width-inset(h)-span/2-.058-random()*.037)
        flake(u,h,span,.118,.018+random()*.022,pick(slate))
      }
    }
    for(let j=0;j<15;j++){
      const u=(random()-.5)*(width*2-.879), h=random()*.577-.076
      if((cut || face===3) && Math.abs(u-centres[0])<1.096)continue
      flake(u,h,.179+random()*.294,.089+random()*.119,.018+random()*.027,pick(slate))
    }
    // A pale coping under the thin dark guard rail visible from below.
    const run=2*(width-inset(top))
    k.box(0,top-.305,front(top)-.043,run+.097,.066,.189,white,K.rubble)
    k.box(0,top,front(top)-.067,run+.104,.077,.239,0xcabb9e,K.plaster)
    k.box(0,deck,front(top)-.127,run,.563,.192,0x947c5d,K.aged)
    if(face===0)continue
    for(let i=0;i<4;i++){
      const u=(run-.38)*(i/4-.5)
      k.box(u,top+.074,front(top)-.19,.048,.668,.048,iron,K.iron)
      k.box(u,top+.066,front(top)-.19,.124,.078,.121,bronze,K.iron)
    }
    k.rod([-.5*run+.19,top+.683,front(top)-.19],
      [.5*run-.19,top+.683,front(top)-.19],.026,iron,K.iron,7)
  }
  k.frame(x,y,z,yaw)
  k.box(0,deck-.21,0,w-inset(top)*2-.07,.214,d-inset(top)*2-.07,0x998673,K.flags)
  k.frame()
}

