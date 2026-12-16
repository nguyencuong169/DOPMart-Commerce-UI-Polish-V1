export type WaveEdge = 'right' | 'left' | 'bottom' | 'top'

/** Static curved leading edge. Its container travels; the paint inside stays fixed. */
export function detailWaveCurtain(w:number,h:number,edge:WaveEdge) {
 const vertical=edge==='right'||edge==='left'
 const extent=vertical?w:h
 const bend=Math.min(extent*.14,96)
 const inset=bend+4
 const travel=extent+inset*2
 const W=w+inset,H=h+inset
 const p=(n:number)=>Number(n.toFixed(1))
 const x=edge==='right'?-inset:W
 const y=edge==='bottom'?-inset:H
 const sign=edge==='right'||edge==='bottom'?1:-1
 const path=vertical
  ? `M ${edge==='right'?W:-inset} ${-inset} H ${x} C ${p(x+sign*bend*2)} ${p(h*.23)} ${p(x-sign*bend*.5)} ${p(h*.76)} ${x} ${H} H ${edge==='right'?W:-inset} Z`
  : `M ${-inset} ${edge==='bottom'?H:-inset} V ${y} C ${p(w*.23)} ${p(y+sign*bend*2)} ${p(w*.76)} ${p(y-sign*bend*.5)} ${W} ${y} V ${edge==='bottom'?H:-inset} Z`
 return { path, axis:vertical?'X':'Y', offset:p(sign*travel) }
}
