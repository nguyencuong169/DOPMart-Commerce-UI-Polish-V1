type CartArt = { node: HTMLElement; box: DOMRect }

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Snapshot the painted pack before Vue refreshes the cart or source row. */
export function captureCartArt(origin: Element | null): CartArt[] {
 if (!origin || reduceMotion()) return []
 const scope = origin.closest('.shop-card,.focus-product,.v43-spotlight-item,.row') ?? origin
 const artwork=scope.querySelectorAll<HTMLElement>(
  '.main-pack>.pack,.ensemble>.pack,.part-image>.pack,.detail-stage .feature>.pack,.item-photo .pack')
 return [...artwork].filter(pack => !pack.closest('.miniature,.pack-back')).slice(0,4).flatMap(pack => {
  const box=pack.getBoundingClientRect()
  if (box.width<8 || box.height<8 || box.bottom<=0 || box.top>=innerHeight) return []
  const image=pack instanceof HTMLImageElement ? pack : pack.querySelector('img')
  let node: HTMLElement
  if (image?.naturalWidth) {
   const copy=document.createElement('img')
   copy.alt=''
   copy.src=image.currentSrc || image.src
   const rect=image.getBoundingClientRect(), css=getComputedStyle(image)
   Object.assign(copy.style,{
    position:'absolute',left:(rect.x-box.x)+'px',top:(rect.y-box.y)+'px',width:rect.width+'px',height:rect.height+'px',
    maxWidth:'none',objectFit:css.objectFit,objectPosition:css.objectPosition,clipPath:css.clipPath,
   })
   node=copy
  } else {
   const paint=getComputedStyle(pack)
   if(paint.backgroundImage==='none')return []
   node=document.createElement('span')
   Object.assign(node.style,{display:'block',inlineSize:'100%',blockSize:'100%',backgroundImage:paint.backgroundImage,
    backgroundSize:paint.backgroundSize,backgroundPosition:paint.backgroundPosition,backgroundRepeat:paint.backgroundRepeat})
  }
  return [{node,box}]
 })
}

export function flyIntoCart(art: CartArt[], target?: Element | null) {
 if(!target || reduceMotion())return
 const end=(target.querySelector('.ico')??target).getBoundingClientRect()
 if(!end.width || end.bottom<0 || end.top>=innerHeight)return
 art.forEach(({node,box},index)=>{
  const ghost=document.createElement('div')
  ghost.className='v43-cart-flight'
  ghost.setAttribute('aria-hidden','true')
  Object.assign(ghost.style,{left:box.x+'px',top:box.y+'px',width:box.width+'px',height:box.height+'px'})
  ghost.append(node)
  document.body.append(ghost)
  const dx=end.x+end.width/2-box.x-box.width/2, dy=end.y+end.height/2-box.y-box.height/2
  const transform=(x:number,y:number,scale:number)=>`translate3d(${x}px,${y}px,0) scale(${scale})`
  const flight=ghost.animate([
   {transform:transform(0,0,1),opacity:.98},
   {transform:transform(dx*.54,dy*.54-32,.6),opacity:1,offset:.58},
   {transform:transform(dx,dy,.10),opacity:0},
  ],{duration:520,delay:index*35,easing:'cubic-bezier(.32,.05,.25,1)',fill:'both'})
  void flight.finished.then(()=>ghost.remove(),()=>ghost.remove())
 })
}
