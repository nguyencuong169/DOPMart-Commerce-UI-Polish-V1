const decodes=new WeakMap<HTMLImageElement,{src:string,pending:Promise<boolean>}>()

/** Reuse decode work for one mounted image; a new source always gets a new job. */
export function decodeArtwork(image:HTMLImageElement):Promise<boolean>{
 const src=image.currentSrc||image.src
 const cached=decodes.get(image)
 if(cached?.src===src)return cached.pending
 const pending=image.decode().then(()=>image.naturalWidth>0,()=>false)
 decodes.set(image,{src,pending})
 return pending
}
export function withinBudget<T>(job:Promise<T>,ms:number,fallback:T):Promise<T>{
 return new Promise(resolve=>{
  const timer=setTimeout(()=>resolve(fallback),ms)
  void job.then(result=>{clearTimeout(timer);resolve(result)},()=>{clearTimeout(timer);resolve(fallback)})
 })
}


/** Keep decoded pixels available across mount/paint without canvas readback. */
export function freezeArtwork(image:HTMLImageElement,template?:HTMLImageElement){
 try{
  if(!image.complete||!image.naturalWidth||!image.naturalHeight)return null
  const canvas=document.createElement('canvas')
  const ratio=Math.min(1,640/Math.max(image.naturalWidth,image.naturalHeight))
  canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio))
  canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio))
  const draw=canvas.getContext('2d')
  if(!draw)return null
  draw.drawImage(image,0,0,canvas.width,canvas.height)
  canvas.setAttribute('aria-hidden','true')
  if(template)canvas.setAttribute('style',template.getAttribute('style')??'')
  return canvas
 }catch{return null}
}
