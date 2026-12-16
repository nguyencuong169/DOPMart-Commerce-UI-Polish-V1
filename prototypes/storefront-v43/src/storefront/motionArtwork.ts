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

/** Paint already decoded pixels in the real pack slot until Vue's new image is ready. */
export function bridgeDecodedArtwork(target:HTMLImageElement,decoded?:HTMLImageElement){
 if(!decoded||decoded===target||!decoded.complete||!decoded.naturalWidth||
  (decoded.currentSrc||decoded.src)!==(target.currentSrc||target.src))return
 const parent=target.parentElement
 if(!parent)return
 const canvas=document.createElement('canvas')
 const scale=Math.min(1,640/Math.max(decoded.naturalWidth,decoded.naturalHeight))
 canvas.width=Math.max(1,Math.round(decoded.naturalWidth*scale))
 canvas.height=Math.max(1,Math.round(decoded.naturalHeight*scale))
 const painter=canvas.getContext('2d')
 if(!painter)return
 try{painter.drawImage(decoded,0,0,canvas.width,canvas.height)}catch{return}
 canvas.setAttribute('aria-hidden','true')
 const cropped=target.classList.contains('studio-photo')&&!target.classList.contains('ground-raw')
 canvas.className=cropped?'detail-photo-bridge is-cropped':'pack detail-photo-bridge'
 if(cropped)canvas.setAttribute('style',target.getAttribute('style')??'')
 const visibility=target.style.visibility
 target.style.visibility='hidden'
 target.after(canvas)
 return ()=>{target.style.visibility=visibility;canvas.remove()}
}
