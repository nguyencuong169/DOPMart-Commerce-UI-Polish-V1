export type WaveEdge = 'right' | 'left' | 'bottom' | 'top'

/** Closed SVG path in CSS pixels. Overscan and vanishing bend avoid seams. */
export function detailWavePath(w:number,h:number,edge:WaveEdge,progress:number):string {
 const p=Math.max(0,Math.min(1,progress))
 const m=3, W=w+m,H=h+m
 const vertical=edge==='right'||edge==='left'
 const distance=vertical?w:h
 const a=Math.sin(Math.PI*p)*Math.min(distance*.12,94)
 const span=(distance+m*2)*p-m
 const n=(value:number)=>Math.round(value*10)/10
 switch(edge){
  case 'right': {
   const x=n(w-span)
   return `M ${W} ${-m} H ${x} C ${n(x+a)} ${n(h*.28)} ${n(x-a*.86)} ${n(h*.7)} ${x} ${H} H ${W} Z`
  }
  case 'left': {
   const x=n(span)
   return `M ${-m} ${-m} H ${x} C ${n(x-a)} ${n(h*.28)} ${n(x+a*.86)} ${n(h*.7)} ${x} ${H} H ${-m} Z`
  }
  case 'bottom': {
   const y=n(h-span)
   return `M ${-m} ${H} V ${y} C ${n(w*.28)} ${n(y+a*.86)} ${n(w*.72)} ${n(y-a)} ${W} ${y} V ${H} Z`
  }
  case 'top': {
   const y=n(span)
   return `M ${-m} ${-m} V ${y} C ${n(w*.28)} ${n(y-a*.86)} ${n(w*.72)} ${n(y+a)} ${W} ${y} V ${-m} Z`
  }
 }
}
