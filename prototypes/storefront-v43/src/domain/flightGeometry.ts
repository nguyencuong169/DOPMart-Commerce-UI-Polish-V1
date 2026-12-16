import type { FlightRect } from '../stores/spatialMotion'

type Boundary = { left:number; top:number; right:number; bottom:number }

/** Keep the visible part of a scrolled card; tiny fragments use the route fallback. */
export function artworkInset(rect:FlightRect,viewport:Boundary) {
 const {left,top,width,height}=rect
 if(![left,top,width,height].every(Number.isFinite)||width<=3||height<=3)return null
 const trims=[
  Math.max(0,viewport.top-top),Math.max(0,left+width-viewport.right),
  Math.max(0,top+height-viewport.bottom),Math.max(0,viewport.left-left),
 ]
 const visibleWidth=width-trims[1]-trims[3],visibleHeight=height-trims[0]-trims[2]
 if(visibleWidth<=3||visibleHeight<=3||visibleWidth*visibleHeight<width*height*.45)return null
 const values=trims.map((px,i)=>px/(i%2?width:height)*100)
 return {clip:`inset(${values.map(px=>px.toFixed(3)+'%').join(' ')})`,clipped:trims.some(px=>px>1)}
}

/** Uniform scale keeps the pack geometry intact; incompatible crops must fade. */
export function artworkFlight(from:FlightRect,to:FlightRect){
 const dx=to.left+to.width/2-from.left-from.width/2
 const dy=to.top+to.height/2-from.top-from.height/2
 const xScale=to.width/from.width,yScale=to.height/from.height
 if(![dx,dy,xScale,yScale].every(Number.isFinite)||xScale<=0||yScale<=0||Math.abs(xScale/yScale-1)>.035)return null
 return `translate3d(${dx}px,${dy}px,0) scale(${Math.sqrt(xScale*yScale)})`
}
