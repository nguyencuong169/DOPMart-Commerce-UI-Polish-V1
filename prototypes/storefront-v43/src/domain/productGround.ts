// Read the displayed alpha silhouette once per URL. Opaque and unreadable
// images still get a shadow, but never a rectangular copy on the floor.
export interface ArtworkBox { left:number; top:number; width:number; height:number }
export interface ProductGround { x: number; y: number; width: number; reflective: boolean; artworkBox?:ArtworkBox }
export const studioGround: ProductGround={x:.5,y:.94,width:.56,reflective:true}
export const fallbackGround: ProductGround={x:.5,y:.94,width:.58,reflective:false}
const known=new Map<string,ProductGround>()

const pending=new Map<string,Promise<ProductGround>>()

function sampleGround(image:HTMLImageElement) {
 const size=192
 let result=fallbackGround
 try {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const pen=canvas.getContext('2d',{willReadFrequently:true})
  if(!pen)return result
  const scale=size/Math.max(image.naturalWidth,image.naturalHeight)
  const w=image.naturalWidth*scale,h=image.naturalHeight*scale
  pen.drawImage(image,(size-w)/2,(size-h)/2,w,h)
  const pixels=pen.getImageData(0,0,size,size).data
  const edges: {left:number;right:number;y:number}[]=[]
  let clear=0,minX=size,minY=size,maxX=-1,maxY=-1
  for(let y=0;y<size;y++){
   let count=0,left=size,right=-1
   for(let x=0;x<size;x++){
    const alpha=pixels[(y*size+x)*4+3]
    if(alpha<40)clear++
    if(alpha>=12){
     minX=Math.min(minX,x);maxX=Math.max(maxX,x)
     minY=Math.min(minY,y);maxY=Math.max(maxY,y)
    }
    if(alpha<180)continue
    left=Math.min(x,left);right=x;count++
   }
   if(count>=size*.06)edges.push({left,right,y})
  }
  if(clear>=size*size*.15&&edges.length>=size*.18){
   const foot=edges.at(-1)!
   // The bottom contour is often rounded. Sample several rows just above
   // the foot rather than using the width of one nearly empty row.
   const lower=edges.slice(-Math.ceil(size*.12))
   const left=Math.min(...lower.map(row=>row.left)),right=Math.max(...lower.map(row=>row.right))
   // Contact rows exclude narrow edges; the sprite viewport must not.
   minX=Math.max(0,minX-1);minY=Math.max(0,minY-1)
   maxX=Math.min(size-1,maxX+1);maxY=Math.min(size-1,maxY+1)
   result={x:(left+right+1)/(2*size),y:(foot.y+1)/size,width:(right-left+1)/size,reflective:true,
    artworkBox:{left:minX/size,top:minY/size,width:(maxX-minX+1)/size,height:(maxY-minY+1)/size}}
  }
 }catch{return fallbackGround}
 return result
}

function sampleCrossOrigin(url:string):Promise<ProductGround> {
 return new Promise(resolve=>{
  const image=new Image()
  image.fetchPriority='low'
  image.crossOrigin='anonymous'
  const finish=(ground:ProductGround)=>{
   image.onload=image.onerror=null
   clearTimeout(timer)
   resolve(ground)
  }
  const timer=setTimeout(()=>finish(fallbackGround),4500)
  image.onload=()=>finish(sampleGround(image))
  image.onerror=()=>finish(fallbackGround)
  image.src=url
 })
}

export async function measureProductGround(image:HTMLImageElement):Promise<ProductGround> {
 const url=image.currentSrc||image.src
 if(!url||!image.complete||!image.naturalWidth)return fallbackGround
 const saved=known.get(url)
 if(saved)return saved
 const current=pending.get(url)
 if(current)return current
 const resolved=new URL(url,location.href)
 let result:ProductGround
 if(/^https?:$/.test(resolved.protocol)&&resolved.origin!==location.origin&&!image.crossOrigin){
  // Preserve the visible image even when the media server disallows canvas
  // access. Only the optional probe requests anonymous CORS.
  const probe=sampleCrossOrigin(url)
  pending.set(url,probe)
  result=await probe
  pending.delete(url)
 }else result=sampleGround(image)
 if(known.size>=256)known.delete(known.keys().next().value!)
 known.set(url,result)
 return result
}
export const groundVars=(ground:ProductGround)=>({
 '--floor-x':ground.x*100+'%',
 '--floor-y':ground.y*100+'%',
 '--floor-width':ground.width,
})
