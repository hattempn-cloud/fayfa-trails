import { rng } from '../core.mjs'

// Thin, irregular courses of cut stone. The pattern wraps on both axes.
// The remaining fine rock normals and colour variations come from the
// world material. These 896 rows share the market's existing texture.
export function paintMasonry(g){
  const r=rng(1212), cols=8,rows=11, w=1024/cols,h=896/rows
  const sites=Array.from({length:rows},(_,j)=>Array.from({length:cols},()=>
    [.12+.72*r()+.44*(j%2),.13+.75*r(),r(),r(),r()]))
  const point=(i,j)=>{
    const [a,b,c,d,e]=sites[(j+2*rows)%rows][(i+2*cols)%cols]
    return [i+a,j+b,c,d,e]
  }
  g.save()
  g.translate(0,3200)
  g.beginPath(); g.rect(0,0,1024,896);g.clip()
  g.fillStyle='#453f39'; g.fillRect(0,0,1024,896)
  g.lineJoin='round'
  for(let i=-2;i<cols+1;i++)for(let j=-1;j<rows+1;j++){
    const [x,y,hue,light,angle]=point(i,j)
    let poly=[[-2,-2],[2,-2],[2,2],[-2,2]]
    for(let l=i-2;l<=i+2;l++)for(let k=j-2;k<=j+2;k++){
      if(l===i&&k===j)continue
      const [xx,yy]=point(l,k),u=xx-x,v=yy-y,z=.5*(u*u+v*v)
      const next=[]
      poly.forEach(([a,b],n)=>{
        const [c,d]=poly[(n+1)%poly.length],e=a*u+b*v-z,f=c*u+d*v-z
        if(e<=0)next.push([a,b])
        if((e<=0)!==(f<=0))next.push([a+(c-a)*e/(e-f),b+(d-b)*e/(e-f)])
      })
      poly=next
    }
    const panel=(f,offset,fill,edge,s)=>{
      g.beginPath()
      for(const [a,b] of poly) g.lineTo((x+a*f)*w,(y+b*f)*h+offset)
      g.closePath()
      g.fillStyle=fill;g.fill()
      if(s){g.lineWidth=s;g.strokeStyle=edge;g.stroke()}
    }
    panel(.995,0,'#655c51','#4c4945',1.05)
    panel(.965,0,'#8d8170','#5b5149',1.2)
    const c=124+light*38,t=hue>.31?(hue-.5)*22:-14
    const shade=g.createLinearGradient((x-.35)*w,(y-.37)*h,(x+.24)*w,(y+.56)*h)
    for(const [u,b] of [[0,10],[1,-12]]){
      const a=c+b
      shade.addColorStop(u,'rgb('+(a+t)+','+(a+t*.36)+','+(a-t*.55)+')')
    }
    panel(.945,.7,shade,'rgba(231,218,199,.32)',1.1)
    g.save();g.clip()
    for(let a=0;a<23;a++){
      const z=h*(y+r()*1.6-.8)
      g.lineWidth=.5+2*r()
      g.strokeStyle=a%3?'rgba(27,23,18,.048)':'rgba(253,238,204,.094)'
      g.beginPath();g.moveTo(x*w-95,z)
      g.lineTo(x*w+95,z+angle*78-44);g.stroke()
    }
    g.restore()
  }
  g.restore()
}
