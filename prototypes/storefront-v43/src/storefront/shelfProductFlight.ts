import { animate, rise } from './productEntry'

const duration = 475
const ease = 'cubic-bezier(.36,.04,.22,1)'
const detailPack = '.detail-stage .feature > .pack'
const copySlot = (id: number) => `.shop-card-link[data-act=detail][data-id="${id}"] .main-pack .pack`
const rect = (el: Element) => el.getBoundingClientRect()
const px = (n: number) => n + 'px'

export function flightTransform(x: number, y: number, sx: number, sy: number) {
 return `translate3d(${px(x)},${px(y)},0) scale(${sx},${sy})`
}

function picture(pack: HTMLElement, pixels?: HTMLImageElement) {
 const img = pack instanceof HTMLImageElement ? pack : pack.querySelector('img')
 if (!img) return
 const src = img.currentSrc || img.src
 const natural = img.naturalWidth ? img : pixels && (pixels.currentSrc || pixels.src) === src ? pixels : undefined
 if (!src || !natural?.naturalWidth || !natural.naturalHeight) return
 const frame = rect(img.closest('.ground-art-window') ?? pack)
 const box = rect(img), style = getComputedStyle(img)
 // The hand-drawn legacy masks can differ between shelf and detail. Let
 // those products use the ordinary entry rather than expose opaque pixels.
 if (style.clipPath !== 'none' || frame.width < 5 || frame.height < 5 || box.width < 5 || box.height < 5) return
 const scale = style.objectFit === 'contain'
  ? Math.min(box.width/natural.naturalWidth, box.height/natural.naturalHeight) : 0
 const width = scale ? natural.naturalWidth*scale : box.width
 const height = scale ? natural.naturalHeight*scale : box.height
 return {pack,img,src,frame, art:{
  x:box.left-frame.left+(box.width-width)/2,
  y:box.top-frame.top+(box.height-height)/2,width,height,
 }}
}

function onScreen({top,bottom,left,right}: DOMRect, edge: number) {
 return bottom > edge+8 && top < innerHeight-8 && right > 8 && left < innerWidth-8
}

export function captureShelfFlight(screen: Element, id: number, opening: boolean, header: number) {
 const pack = screen.querySelector<HTMLElement>(opening ? copySlot(id) : detailPack)
 const source = pack && picture(pack)
 if (!source || !onScreen(source.frame,header)) return
 const surface = screen.querySelector('.surface')
 const paint = surface ? getComputedStyle(surface).background : ''
 return {source,opening,id,paint,viewport:[innerWidth,innerHeight] as const}
}

export function shelfFlightTarget(screen: Element, flight: NonNullable<ReturnType<typeof captureShelfFlight>>) {
 return screen.querySelector<HTMLElement>(flight.opening ? detailPack : copySlot(flight.id))
}

export function pinShelfFlight(host: HTMLElement, flight: NonNullable<ReturnType<typeof captureShelfFlight>>) {
 const {source,opening}=flight
 const ghost=document.createElement('div')
 ghost.className='shelf-flight-art'
 ghost.dataset.shelfFlight=opening?'open':'back'
 ghost.setAttribute('aria-hidden','true')
 const copy=document.createElement('img')
 copy.src=source.src
 copy.alt=''
 ghost.append(copy)
 const a=source.frame,old=source.art
 Object.assign(ghost.style,{left:px(a.left),top:px(a.top),width:px(a.width),height:px(a.height)})
 Object.assign(copy.style,{left:px(old.x),top:px(old.y),width:px(old.width),height:px(old.height)})
 host.append(ghost)
 return {ghost,copy}
}

export function playShelfFlight(
 pinned: ReturnType<typeof pinShelfFlight>, screen: HTMLElement, flight: NonNullable<ReturnType<typeof captureShelfFlight>>,
 header: number, outgoingDone: () => void, returnScene?: HTMLElement | null,
) {
 const {source,opening}=flight
 const targetPack=shelfFlightTarget(screen,flight)
 const target=targetPack&&picture(targetPack,source.img)
 if (!target || (opening && target.src !== source.src) || !onScreen(target.frame,header) ||
     flight.viewport[0]!==innerWidth || flight.viewport[1]!==innerHeight ||
     matchMedia('(prefers-reduced-motion: reduce)').matches) return
 const {ghost,copy}=pinned
 const a=source.frame,b=target.frame,old=source.art,next=target.art
 const realArt=target.pack.querySelector<HTMLElement>('.ground-art-window') ?? target.pack
 const previous=realArt.style.visibility
 realArt.style.visibility='hidden'
 const animations:Animation[]=[]
 const track=(a:Animation|undefined)=>{if(a)animations.push(a);return a}
 const pace=opening?ease:'cubic-bezier(.28,.30,.25,1)'
 const sx=b.width/a.width,sy=b.height/a.height
 const artTravel=[{transform:flightTransform(0,0,1,1)},
  {transform:flightTransform(next.x/sx-old.x,next.y/sy-old.y,next.width/(old.width*sx),next.height/(old.height*sy))}]
 track(animate(copy,artTravel,duration,0,pace,'both'))
 // Detail can be showing a lốc while the catalog slot still shows a lon/hộp.
 // Bring the selected package back, then blend to the catalog's own artwork
 // before handing off at that slot. Never use a different product's image.
 if(!opening&&target.src!==source.src){
  const incoming=copy.cloneNode() as HTMLImageElement
  incoming.src=target.src
  incoming.style.opacity='0'
  ghost.append(incoming)
  track(animate(incoming,artTravel,duration,0,pace,'both'))
  const fade=[{opacity:0,offset:0},{opacity:0,offset:.43},{opacity:1,offset:.86},{opacity:1,offset:1}]
  track(animate(incoming,fade,duration,0,'linear','both'))
  track(animate(copy,fade.map(frame=>({...frame,opacity:1-frame.opacity})),duration,0,'linear','both'))
 }

 const outer=track(animate(ghost,[{transform:flightTransform(0,0,1,1)},
  {transform:flightTransform(b.left-a.left,b.top-a.top,sx,sy)}],duration,0,pace,'both'))

 let wave: HTMLElement | undefined
 if(!opening){
  // Retain the actual outgoing scene while the list appears underneath.
  // Fading only its tint would leave the text and neighbouring cards cutting
  // abruptly even when the pack's measured path is continuous.
  track(animate(returnScene??null,[{opacity:1},{opacity:0}],235,0,'ease-in-out','both'))
 }else{
  const surface=screen.querySelector<HTMLElement>(':scope > .surface')
  wave=document.createElement('div')
  wave.className='shelf-flight-wave'
  wave.setAttribute('aria-hidden','true')
  wave.style.background=flight.paint
  const paint=document.createElement('div')
  paint.className='shelf-flight-paint'
  paint.style.background=surface?getComputedStyle(surface).background:flight.paint
  wave.append(paint)
  surface?.after(wave)
  track(animate(paint,[{transform:'translate3d(0,109%,0)'},{transform:'translate3d(0,0,0)'}],390,0,ease,'both'))
  track(animate(surface,[{opacity:0},{opacity:0}],390,0,ease,'both'))
  track(rise(screen.querySelector('.return-list-heading'),'4px',100,200,0))
  track(rise(screen.querySelector('.product-intro'),'7px',90,235,0))
  track(rise(screen.querySelector('.detail-depth'),'9px',170,250,0))
  track(rise(screen.querySelector('.detail-amount'),'9px',276,205,0))
  track(rise(screen.querySelector('.purchase'),'8px',305,220,0))
  track(rise(screen.querySelector('.detail-switcher'),'6px',290,205,0))
  screen.querySelectorAll('.detail-stage .feature :is(.shade,.detail-cast-shadow,.pack-reflection)').forEach(floor=>{
   track(animate(floor,[{opacity:0},{opacity:getComputedStyle(floor).opacity}],215,260,ease))
  })
 }
 const abort=new AbortController()
 let done=false
 let handoff:number|undefined
 const cleanup=()=>{
  if(done)return
  done=true
  abort.abort()
  window.clearTimeout(handoff)
  realArt.style.visibility=previous
  animations.forEach(effect=>effect.cancel())
  ghost.remove()
  wave?.remove()
  outgoingDone()
 }
 const options={passive:true,signal:abort.signal}
 window.addEventListener('resize',cleanup,options)
 window.visualViewport?.addEventListener('resize',cleanup,options)
 const anchor=window.scrollY
 window.addEventListener('scroll',()=>{if(Math.abs(window.scrollY-anchor)>2)cleanup()},{...options})
 matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',cleanup,{signal:abort.signal})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanup()},{signal:abort.signal})
 // The fixed copy holds its endpoint until the real image can paint.
 void Promise.allSettled(animations.map(effect=>effect.finished)).then(()=>{
  if(done)return
  if(target.img.complete&&target.img.naturalWidth)cleanup()
  else {
   handoff=window.setTimeout(cleanup,100)
   void target.img.decode().then(cleanup,cleanup)
  }
 })
 if(!outer)cleanup()
 return cleanup
}
