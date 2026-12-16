import { gsap } from 'gsap'

const nodes=(root:Element,selector:string)=>Array.from(root.querySelectorAll<HTMLElement>(selector))
export function leaveSpatialPage(screen:Element,from:'home'|'shelf'){
 const tl=gsap.timeline()
 if(from==='home'&&scrollY<innerHeight*.55){
  tl.to(nodes(screen,'.home-fold .copy'),{x:-40,opacity:0,duration:.25,ease:'power2.in'},0)
  tl.to(nodes(screen,'.home-fold .showcase'),{scale:1.12,y:-24,opacity:0,duration:.25,ease:'power2.in'},0)
  tl.to(nodes(screen,'.office-links .office-link'),{y:90,opacity:0,duration:.2,stagger:.04,ease:'power2.in'},0)
 }else{
  tl.to(nodes(screen,from==='shelf'?'.shelf-heading,.shelf-grid,.shelf-links':'.home-collections'),
   {opacity:0,y:-8,duration:.18,ease:'power2.in'},0)
 }
 return tl
}

export function enterSpatialPage(screen:Element,view:'home'|'shelf'){
 const tl=gsap.timeline()
 if(view==='shelf'){
  // The shelf owns the column sequence, including the first fold.
  tl.fromTo(nodes(screen,'.shelf-links'),{y:-16,opacity:0},
   {y:0,opacity:1,duration:.28,ease:'power3.out',clearProps:'transform,opacity'},0)
 }else{
  tl.fromTo(nodes(screen,'.home-fold .copy,.home-fold .showcase,.office-links .office-link'),
   {opacity:0,y:16},{opacity:1,y:0,duration:.29,stagger:.038,ease:'power3.out',clearProps:'transform,opacity'})
 }
 return tl
}
