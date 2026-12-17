import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { newPath } from '../domain/shelf'
import newSignature from '../assets/titles/v43-new-signature.svg?raw'
import dealsSignature from '../assets/titles/v43-deals-signature.svg?raw'
import comboSignature from '../assets/titles/v43-combo-signature.svg?raw'
import { shopSections } from '../domain/catalog'
interface TourContext { viewport:HTMLElement; svg:(icon:string)=>string; isDrawerOpen:()=>boolean; setHeaderSection:(section:number)=>void; shopIcons:string[] }
interface TourRange { first:number; end:number; moves:number; unit:number; visible:number; slot:number; columns:number[] }
interface Drag { id:number; x:number; y:number; group:number; start:number; moved:boolean; stop?:number }
export function useProductTour({viewport,svg,isDrawerOpen,setHeaderSection,shopIcons}:TourContext){
const $ = (sel:string,root:ParentNode=document) => root.querySelector<HTMLElement>(sel)!
const $$ = (sel:string,root:ParentNode=document) => [...root.querySelectorAll<HTMLElement>(sel)]
const reduce=matchMedia('(prefers-reduced-motion:reduce)')
// Mobile advances in complete vertical pages. Desktop retains horizontal shelves.
const tourSections=[1,2,4]
const tourTitles=['Sản phẩm mới','Khuyến mãi','Combo']
const tourSignatures=[newSignature,dealsSignature,comboSignature]
const signedTitles=new Set<number>()

// Keep existing review links, while using the combined look for normal visits.
const tourSample=new URLSearchParams(location.search).get('thu')??''
const tourPreset=new Map([['guong','mirror'],['nhip-tho','breathe'],['ket-hop','mirror breathe'],['combo','mirror breathe'],['combo-cuoi','mirror breathe'],['khuyen-mai','mirror breathe']]).get(tourSample)
const sampleStyle=tourPreset||'mirror breathe'


gsap.registerPlugin(ScrollTrigger)
function homeTour(){
 const captions=['Mới về','Khuyến mãi','Combo']
 const tabs=tourSections.map((id,i)=>
  `<button role="tab" type="button" id="tour-tab-${id}" aria-controls="tour-panel-${id}" aria-label="${captions[i]}" title="${shopSections[id][0]}" aria-selected="${i===0}" tabindex="${i?-1:0}"><span class="tab-caption">${svg(shopIcons[id])}${captions[i]}</span></button>`).join('')
 const panels=tourSections.map((id,i)=>
  `<div class="tour-panel" role="tabpanel" id="tour-panel-${id}" aria-labelledby="tour-tab-${id}" ${i?'inert hidden':''}>
     <div class="tour-frame"><div class="tour-row"></div></div>
   </div>`).join('')
 return `<section class="home-collections" aria-label="Khám phá sản phẩm">
  ${tourSections.map(()=>'<span class="tour-stop" aria-hidden="true"></span>').join('')}
  <div class="tour-stage ${sampleStyle}">
   <div class="tour-heading">
    <h2 class="tour-title signature-title"></h2><button type="button" class="tour-person" data-act="group" hidden></button>
    ${tourSections.map((id,index)=>{
     const [name,slug]=shopSections[id]
     return `<a class="tour-all" data-act="shop-section" href="#${id===1?newPath:slug}" data-id="${id}" aria-label="Xem tất cả ${name.toLocaleLowerCase('vi')}" ${index===0?'':'hidden'}>
     <span class="tour-all-caption" aria-hidden="true">Xem tất cả</span>
     <span class="tour-arrow" aria-hidden="true"></span>
    </a>`
    }).join('')}
   </div>
   <div class="tour-tabs" role="tablist" aria-label="Nhóm sản phẩm">${tabs}</div>
   <div class="tour-window">${panels}</div>
  </div>
 </section>`
}
function mountTour(root:HTMLElement,restoreY=0){
 const scene=$('.tour-stage',root),track=$('.tour-window',scene),tabs=$$('[role=tab]',scene)
 const panels=$$('.tour-panel',scene),rows=$$('.tour-row',scene),cards=rows.map(row=>$$('.shop-card',row))
 const links=$$('.tour-all',scene),events=new AbortController(),signal=events.signal
 const title=$('.tour-title',scene),stops=$$('.tour-stop',root)
 let onePage=false,sideways=false
 // Run the same per-glyph pen masks as the standalone HTML, once per title.
 let titleVisible=false
 function sign(){
  if(!titleVisible||current<0||signedTitles.has(current))return
  signedTitles.add(current)
  title.classList.remove('pending')
  if(reduce.matches)return
  title.classList.add('signing')
  title.querySelector('svg>g:last-child mask path:last-child')?.addEventListener('animationend',event=>{
   if(title.contains(event.currentTarget as Node))title.classList.remove('signing')
  },{once:true})
 }
 function heading(){
  const label=document.createElement('span')
  label.className='sr'
  label.textContent=tourTitles[current]
  // Static, checked-in SVG assets, never catalog/API markup.
  const glyphs=new DOMParser().parseFromString(tourSignatures[current],'image/svg+xml').documentElement
  title.classList.remove('signing')
  title.classList.toggle('pending',!signedTitles.has(current)&&!reduce.matches)
  title.replaceChildren(label,glyphs)
  title.style.setProperty('--ratio',String(Number(glyphs.getAttribute('viewBox')?.split(' ')[2])/111))
  sign()
 }
 const inkObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(([record])=>{
  if(signal.aborted)return
  titleVisible=record.isIntersecting&&record.intersectionRatio>=.5
  sign()
 },{threshold:.5}):null
 if(inkObserver)inkObserver.observe(title)
 else titleVisible=true
 const bound=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
 const state={offset:0}
 let current=-1,visible:number,slot:number,run:number,ranges:TourRange[],total:number,trigger:ScrollTrigger,instant=false,drag:Drag|null=null,entered=false,destination=-1
 function measure(){
  const width=track.getBoundingClientRect().width
  onePage=getComputedStyle(scene).getPropertyValue('--one-page').trim()==='1'
  // Stable native snap points keep a flick from skipping a collection.
  const unit=onePage?Math.round(scene.clientHeight*.53):bound(scene.clientHeight*.37,215,400)
  total=0
  ranges=cards.map((group,index)=>{
   const css=getComputedStyle(panels[index])
   const visible=Number(css.getPropertyValue('--shown'))
   const slot=width/visible
   const perColumn=Number(css.getPropertyValue('--rows'))||1
   const columns=group.map((card,n)=>onePage?n%visible:n)
   if(onePage){
    const first=unit*index
    stops[index].style.top=first+'px'
    total=first
    return {first,end:first+unit/2,moves:0,unit,visible,slot,columns}
   }
   const moves=Math.max(0,Math.ceil(group.length/perColumn)-visible)
   const start=total
   // A little room on both sides lets users read the final card before switching.
   total+=unit*(moves+.92)
   return {start,first:start+unit*.38,end:total,moves,unit,visible,slot,columns}
  })
  run=Math.round(total)
  root.style.setProperty('--run',run+'px')
 }
 // Animate only cards in view. A reversal cancels the previous entrance in place.
 const arrivals=new Map<HTMLElement,Animation>()
 function arrive(card:HTMLElement,dir:number,delay=0){
  arrivals.get(card)?.cancel()
  if(reduce.matches||!card.animate)return
  const shift=dir*Math.min(42,slot*.13)
  const vertical=onePage&&!sideways
  const entrance=card.animate([
   {opacity:0,transform:`translate3d(${vertical?0:shift}px,${vertical?dir*26:onePage?0:16}px,0)`},
   {opacity:1,transform:'translate3d(0,0,0)'}
  ],{duration:onePage?370:475,delay,fill:'backwards',easing:'cubic-bezier(.2,.76,.19,1)'})
  arrivals.set(card,entrance)
  entrance.onfinish=()=>arrivals.delete(card)
 }
 function introduce(dir:number){
  const list=cards[current].filter(el=>!el.inert)
  if(dir<0)list.reverse()
  list.forEach((card,n)=>arrive(card,dir,n*(onePage?43:90)))
 }
 // Each stop is an integral number of equal-width columns. Only the
 // in-between frames of a swipe or tween can cross a column boundary.
 function draw(){
  const offset=state.offset
  rows[current].style.transform='translate3d('+(-100*offset/visible)+'%,0,0)'
  const first=Math.round(offset)
  cards[current].forEach((card,n)=>{
   const col=ranges[current].columns[n]
   const outside=col<first||col>=first+visible
   if(card.inert!==outside)card.inert=outside
   card.classList.toggle('offstage',col+1<=offset||col>=offset+visible)
  })
 }
 function change(i:number,direction:number){
  const old=current
  current=i
  viewport.dataset.collection=String(tourSections[i])
  heading()
  tabs.forEach((tab,n)=>{
   tab.setAttribute('aria-selected',String(n===i))
   tab.tabIndex=n===i?0:-1
  })
  if(tabs.includes(document.activeElement as HTMLElement))tabs[i].focus({preventScroll:true})
  links.forEach((link,index)=>{link.hidden=index!==i})
  const moving=old>=0&&entered&&!reduce.matches
  gsap.killTweensOf(panels)
  panels.forEach((el,n)=>{
   el.inert=n!==i
   el.hidden=n!==i&&(!moving||n!==old)
   if(n!==old)gsap.set(el,{clearProps:'opacity,transform'})
  })
  if(moving){
   const vertical=onePage&&!sideways
   gsap.to(panels[old],{x:vertical?0:-direction*Math.min(48,slot*.18),y:vertical?-direction*24:0,opacity:0,duration:onePage ? .17 : .24,ease:'power2.inOut',
    onComplete:()=>{panels[old].hidden=true},clearProps:'opacity,transform'})
  }
 }
 function pinChrome(st:ScrollTrigger){
  const y=window.scrollY
  const pinned=y>=st.start-1&&y<=st.end+1
  viewport.classList.toggle('tour-pinned',pinned)
  const section=tourSections[current]
  setHeaderSection(pinned?(section===1?0:section??-1):-1)
 }
 function render(st:ScrollTrigger,now=false){
  const distance=st.progress*total
  const index=ranges.findIndex((r,n)=>distance<r.end||n===ranges.length-1)
  const range=ranges[index]
  visible=range.visible
  slot=range.slot
  const travel=bound((distance-range.first)/range.unit,0,range.moves)
  const dragging=!onePage&&!!drag?.moved
  const offset=dragging&&!reduce.matches?travel:Math.round(travel)
  const switching=index!==current
  const dir=Math.sign(index-current)
  if(switching)change(index,dir)
  pinChrome(st)
  // Do not restart a tween on every wheel tick inside the same stop.
  if(now||switching||instant||reduce.matches||dragging){
   track.classList.toggle('is-moving',dragging)
   gsap.killTweensOf(state)
   destination=state.offset=offset
   draw()
   if(switching&&entered)introduce(dir)
  }else if(offset!==destination){
   // Within a desktop collection the reference moves the row as a unit.
   // Only entering or switching collections replays the card stagger.
   destination=offset
   track.classList.add('is-moving')
   gsap.to(state,{offset,duration:.46,ease:'power3.out',overwrite:true,onUpdate:draw,
    onComplete:()=>track.classList.remove('is-moving')})
  }
 }
 function seek(index:number,offset:number,immediate=false){
  if(index<0||index>=ranges.length)return
  const r=ranges[index]
  const distance=r.first+bound(offset,0,r.moves)*r.unit
  instant=immediate
  sideways=onePage&&!immediate
  window.scrollTo({top:Math.round(trigger.start+distance),behavior:'instant'})
  // Invalidate the cached scroll position before resolving a keyboard or swipe step.
  ScrollTrigger.update()
  render(trigger)
  instant=false
  sideways=false
 }
 function stepBy(dir:number){
  const n=Math.round(destination)+dir
  if(n<0&&current>0)seek(current-1,ranges[current-1].moves)
  else if(n>ranges[current].moves&&current<ranges.length-1)seek(current+1,0)
  else seek(current,n)
 }
 // After rotation the old scroll position may belong to a different collection.
 // Save the logical stop before the browser recalculates the scroll range.
 let measuredWidth=innerWidth
 let resume:{index:number; offset:number}|undefined
 window.addEventListener('resize',()=>{
  if(innerWidth===measuredWidth)return
  measuredWidth=innerWidth
  if(!resume && current>=0 && viewport.classList.contains('tour-pinned')){
   resume={index:current,offset:Math.round(destination)}
  }
 },{capture:true,passive:true,signal})
 measure()
 trigger=ScrollTrigger.create({
  trigger:root,start:'top top',end:()=>'+='+run,
  onRefreshInit:measure,onRefresh:st=>{
   if(!resume)return render(st,true)
   const {index,offset}=resume
   resume=undefined
   seek(index,offset,true)
  },
  onUpdate:st=>render(st)
 })
 render(trigger,true)
 window.addEventListener('scroll',()=>pinChrome(trigger),{passive:true,signal})
 // Observe the fixed frame. The last cards can be on screen even after
 // the translated row's original bounding box has left the viewport.
 const frames=$$('.tour-frame',scene)
 let restoring=restoreY>0
 const entry='IntersectionObserver' in window?new IntersectionObserver(records=>{
  if(signal.aborted)return
  const record=records.find(item=>item.target===frames[current])
  if(!record)return
  scene.classList.toggle('in-view',record.isIntersecting)
  if(record.isIntersecting){
   if(!entered&&!restoring)introduce(1)
   entered=true
   restoring=false
  }else if(record.boundingClientRect.top>=innerHeight){
   entered=restoring=false
  }
 },{threshold:0}) : null
 if(entry)frames.forEach(row=>entry.observe(row))
 else{entered=true;scene.classList.add('in-view')}
 track.addEventListener('focusin',e=>{
  const card=(e.target as Element).closest<HTMLElement>('.shop-card')
  if(card)arrivals.get(card)?.finish()
 },{signal})
 tabs.forEach((tab,i)=>{
  tab.addEventListener('click',()=>seek(i,0),{signal})
  tab.addEventListener('keydown',e=>{
   let next
   if(e.key==='ArrowRight')next=(i+1)%tabs.length
   else if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length
   else if(e.key==='Home')next=0
   else if(e.key==='End')next=tabs.length-1
   else return
   e.preventDefault();e.stopPropagation()
   seek(next,0)
   tabs[next].focus({preventScroll:true})
  },{signal})
 })
 // Vertical gestures stay with the browser, including momentum, pinch zoom
 // and leaving the tour. A horizontal swipe selects a single adjacent tab.
 function acceptGesture(e:PointerEvent){
  return onePage||track.contains(e.target as Node)
 }
 let suppress=false
 scene.addEventListener('click',e=>{
  if(!suppress||!e.detail)return
  e.preventDefault();e.stopPropagation()
  suppress=false
 },{signal,capture:true})
 scene.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||!acceptGesture(e))return
  suppress=false
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:window.scrollY,moved:false,group:current}
 },{signal})
 scene.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=drag.x-e.clientX,dy=drag.y-e.clientY
  if(onePage){
   if(!drag.moved){
    if(Math.abs(dy)>8&&Math.abs(dy)>=Math.abs(dx)){drag=null;return}
    if(Math.abs(dx)<10||Math.abs(dx)<1.25*Math.abs(dy))return
    drag.moved=suppress=true
    scene.setPointerCapture(e.pointerId)
   }
   return
  }
  if(!drag.moved){
   if(Math.abs(dx)<8||Math.abs(dx)<Math.abs(dy))return
   drag.moved=suppress=true
   track.setPointerCapture(e.pointerId)
   const r=ranges[current]
   drag.stop=Math.round(state.offset)
   drag.group=current
   drag.start=trigger.start+r.first+state.offset*r.unit
  }
  window.scrollTo({top:bound(drag.start+dx/slot*ranges[current].unit,trigger.start,trigger.end),behavior:'instant'})
 },{signal})
 function release(e:PointerEvent){
  if(!drag||drag.id!==e.pointerId)return
  const {moved,stop,group,x,y}=drag
  if(onePage){
   drag=null
   const dx=x-e.clientX,dy=y-e.clientY
   if(moved&&e.type==='pointerup'&&Math.abs(dx)>=Math.min(44,scene.clientWidth*.09)&&Math.abs(dx)>1.15*Math.abs(dy)){
    seek(group+Math.sign(dx),0)
   }
   if(moved)setTimeout(()=>{suppress=false},180)
   return
  }
  if(moved)ScrollTrigger.update()
  drag=null
  track.classList.remove('is-moving')
  if(moved){
   const distance=state.offset-stop!
   const shortSwipe=group===current&&Math.abs(distance)*slot>=Math.min(48,slot*.3)&&Math.abs(distance)<.5
   seek(current,shortSwipe?stop!+Math.sign(distance):Math.round(state.offset))
   setTimeout(()=>{suppress=false},160)
  }
 }
 scene.addEventListener('pointerup',release,{signal})
 scene.addEventListener('pointercancel',release,{signal})
 scene.addEventListener('pointerleave',e=>{if(!drag?.moved)release(e)},{signal})
 // Vertical wheel and touch scrolling stay native, including at both boundaries.
 let wheelX=0,wheelTime=0,wheelTaken=false
 scene.addEventListener('wheel',e=>{
  if(e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY)||isDrawerOpen())return
  const y=window.scrollY
  if(y<trigger.start-1||y>trigger.end+1)return
  if(e.cancelable)e.preventDefault()
  const delta=e.deltaX*(e.deltaMode===1?16:1)
  if(!onePage){window.scrollBy(0,delta);return}
  if(e.timeStamp-wheelTime>180){wheelX=0;wheelTaken=false}
  wheelTime=e.timeStamp
  wheelX+=delta
  if(!wheelTaken&&Math.abs(wheelX)>35){
   wheelTaken=true
   seek(current+Math.sign(wheelX),0)
  }
 },{passive:false,signal})
 return {
  stepBy,
  preview(){
   const last=ranges.length-1
   if(tourSample==='combo-cuoi')seek(last,ranges[last].moves,true)
   else if(tourSample==='combo')seek(last,0,true)
   else if(tourSample==='khuyen-mai')seek(1,0,true)
   else seek(0,0,true)
  },
  reset(){ScrollTrigger.update();render(trigger,true)},
  destroy(){
   events.abort()
   trigger.kill()
   entry?.disconnect()
   inkObserver?.disconnect()
   arrivals.forEach(animation=>animation.cancel())
   arrivals.clear()
   gsap.killTweensOf([state,...panels,...cards.flat()])
   viewport.classList.remove('tour-pinned')
   setHeaderSection(-1)
  }
 }
}


return {mountTour,homeTour,tourSample,tourPreset,tourSections,refresh:()=>ScrollTrigger.refresh()}
}
