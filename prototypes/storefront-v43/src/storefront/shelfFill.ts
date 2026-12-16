import { animate } from './productEntry.ts'

export const shelfFillId='shelf-fill'
const duration=315
const settleMs=62
const ease='cubic-bezier(.18,.74,.24,1)'

/** Rightmost occupied column leads. Both rows in the same column move together. */
export function shelfColumnDelays(slots:number[],columns:number,beat=settleMs){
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
  slots.forEach((_,card)=>card.removeAttribute('data-shelf-pending'))
  active.forEach(animation=>animation.cancel())
  active.clear()
 }
 function finishFocus(card:Element){
  for(const anim of card.getAnimations())if(anim.id===shelfFillId)anim.finish()
 }
 function visible(rect:DOMRect,top:number){
  return rect.bottom>top&&rect.top<innerHeight
 }
 function play(group:Element[]){
  const cards=group.filter(card=>slots.has(card)&&!seen.has(card))
  const columns=Math.max(1,Number(getComputedStyle(grid).getPropertyValue('--cols'))||4)
  const compact=columns<4||innerHeight<=525
  const delays=shelfColumnDelays(cards.map(card=>slots.get(card)!),columns,compact?52:settleMs)
  cards.forEach((card,index)=>{
   seen.add(card)
   card.removeAttribute('data-shelf-pending')
   observer?.unobserve(card)
   if(reduce.matches||card.contains(document.activeElement))return
   // Reserve the final cells from frame one; only paint moves by a few pixels.
   // Animating the parent leaves miniature/hover transforms on art children untouched.
   const effect=animate(card,[
    {opacity:0,transform:`translate3d(${compact?12:22}px,6px,0)`},
    {opacity:1,transform:'translate3d(0,0,0)'},
   ],compact?270:duration,delays[index],ease)
   if(effect){
    effect.id=shelfFillId
    active.add(effect)
    const dispose=()=>active.delete(effect)
    void effect.finished.then(dispose,dispose)
   }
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
  else play(initial)
  cards.forEach(card=>{
   if(seen.has(card))return
   card.setAttribute('data-shelf-pending','')
   observer?.observe(card)
  })
 }
 const focus=(event:FocusEvent)=>{
  if(!(event.target instanceof Element))return
  const card=event.target.closest('.shop-card')
  if(card){seen.add(card);card.removeAttribute('data-shelf-pending');observer?.unobserve(card);finishFocus(card)}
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
