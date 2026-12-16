import { animate } from './productEntry.ts'
import { decodeArtwork, withinBudget } from './motionArtwork.ts'
import { showroomTiming } from './motionTiming.ts'

export const shelfFillId='shelf-fill'
const tuning=showroomTiming.shelf
const ease='cubic-bezier(.18,.74,.24,1)'

/** Rightmost occupied column leads. Both rows in the same column move together. */
export function shelfColumnDelays(slots:number[],columns:number,beat:number=tuning.initial.desktop.beat){
 const rightmost=slots.reduce((last,slot)=>Math.max(last,slot%columns),0)
 return slots.map(slot=>(rightmost-slot%columns)*beat)
}

export function createShelfFill(grid:HTMLElement,header:HTMLElement,reduce:MediaQueryList){
 let observer:IntersectionObserver|undefined
 let frame=0,cycle=0
 const active=new Set<Animation>()
 const seen=new WeakSet<Element>()
 const batch=new Set<Element>()
 let slots=new Map<Element,number>()
 const cancel=()=>{
  cycle++
  observer?.disconnect()
  if(frame)cancelAnimationFrame(frame)
  frame=0
  batch.clear()
  slots.forEach((_,card)=>{card.removeAttribute('data-shelf-pending');card.removeAttribute('data-shelf-art')})
  active.forEach(animation=>animation.cancel())
  active.clear()
 }
 function finishFocus(card:Element){
  for(const anim of card.getAnimations())if(anim.id===shelfFillId)anim.finish()
 }
 function visible(rect:DOMRect,top:number){
  return rect.bottom>top&&rect.top<innerHeight
 }
 function keep(effect:Animation|undefined,id:string){
  if(!effect)return
  effect.id=id
  active.add(effect)
  const dispose=()=>active.delete(effect)
  void effect.finished.then(dispose,dispose)
 }
 function play(group:Element[],first=false){
  const cards=group.filter(card=>slots.has(card)&&!seen.has(card))
  if(!cards.length)return
  const token=cycle
  const top=header.getBoundingClientRect().bottom
  const columns=Math.max(1,Number(getComputedStyle(grid).getPropertyValue('--cols'))||4)
  const compact=columns<4||innerHeight<=525
  const pace=(first?tuning.initial:tuning.scroll)[compact?'compact':'desktop']
  const delays=shelfColumnDelays(cards.map(card=>slots.get(card)!),columns,pace.beat)
  let released=false
  const ready=cards.map(card=>{
   seen.add(card)
   observer?.unobserve(card)
   const images=Array.from(card.querySelectorAll<HTMLImageElement>('.main-pack img,.ensemble img'))
   if(!images.length)return Promise.resolve(true)
   card.setAttribute('data-shelf-art','pending')
   return Promise.all(images.map(decodeArtwork)).then(results=>{
    if(token!==cycle)return false
    // Errors remove the img in ProductPack and expose its existing fallback glyph.
    card.removeAttribute('data-shelf-art')
    if(released&&results.some(Boolean)&&!reduce.matches)
     keep(animate(card.querySelector('.shop-art'),[{opacity:0},{opacity:1}],tuning.lateArt),shelfFillId+'-art')
    return results.every(Boolean)
   })
  })
  void withinBudget(Promise.all(ready),tuning.readyBudget,[]).then(()=>{
   if(token!==cycle)return
   released=true
   cards.forEach((card,index)=>{
    card.removeAttribute('data-shelf-pending')
    if(reduce.matches||card.contains(document.activeElement)||!visible(card.getBoundingClientRect(),top))return
    // Card enters as a unit. A slow file has a quiet placeholder, never a
    // contact shadow by itself, and cannot hold the remaining columns.
    keep(animate(card,[
     {opacity:0,transform:`translate3d(${pace.x}px,${pace.y}px,0)`},
     {opacity:1,transform:'translate3d(0,0,0)'},
    ],pace.duration,delays[index],ease),shelfFillId)
   })
  })
 }
 function reveal(skipVisible=false){
  cancel()
  const token=cycle
  const cards=Array.from(grid.querySelectorAll('.shop-card'))
  slots=new Map(cards.map((card,index)=>[card,index]))
  cards.forEach(card=>seen.delete(card))
  if(typeof IntersectionObserver!=='function')return
  observer=new IntersectionObserver(entries=>{
   if(token!==cycle)return
   for(const {target,isIntersecting} of entries){
    if(isIntersecting&&!seen.has(target))batch.add(target)
   }
   if(frame||!batch.size)return
   frame=requestAnimationFrame(()=>{
    frame=0
    const top=header.getBoundingClientRect().bottom
    // A fast scroll can pass several rows before the same paint.
    const current=Array.from(batch).filter(card=>visible(card.getBoundingClientRect(),top))
    batch.clear()
    play(current)
   })
  },{threshold:.035})
  const top=header.getBoundingClientRect().bottom
  const initial=cards.filter(card=>visible(card.getBoundingClientRect(),top))
  if(skipVisible||reduce.matches)initial.forEach(card=>seen.add(card))
  else {initial.forEach(card=>{if(!card.contains(document.activeElement))card.setAttribute('data-shelf-pending','')});play(initial,true)}
  cards.forEach(card=>{
   if(seen.has(card))return
   card.setAttribute('data-shelf-pending','')
   observer?.observe(card)
  })
 }
 const focus=(event:FocusEvent)=>{
  if(!(event.target instanceof Element))return
  const card=event.target.closest('.shop-card')
  if(card){play([card]);card.removeAttribute('data-shelf-pending');finishFocus(card)}
 }
 const preferences=()=>{if(reduce.matches){active.forEach(effect=>effect.cancel());active.clear()}}
 grid.addEventListener('focusin',focus)
 reduce.addEventListener('change',preferences)
 return {reveal,destroy(){
  cancel()
  grid.removeEventListener('focusin',focus)
  reduce.removeEventListener('change',preferences)
 }}
}
