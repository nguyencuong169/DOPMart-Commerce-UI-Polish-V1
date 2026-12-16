import { gsap } from 'gsap'

const nodes=(root:Element,selector:string)=>Array.from(root.querySelectorAll<HTMLElement>(selector))
export function leaveSpatialHome(screen:Element){
 const tl=gsap.timeline()
 if(scrollY<innerHeight*.55){
  tl.to(nodes(screen,'.home-fold .copy'),{x:-40,opacity:0,duration:.25,ease:'power2.in'},0)
  tl.to(nodes(screen,'.home-fold .showcase'),{scale:1.12,y:-24,opacity:0,duration:.25,ease:'power2.in'},0)
  tl.to(nodes(screen,'.office-links .office-link'),{y:90,opacity:0,duration:.2,stagger:.04,ease:'power2.in'},0)
 }else{
  tl.to(nodes(screen,'.home-collections'),
   {opacity:0,y:-8,duration:.18,ease:'power2.in'},0)
 }
 return tl
}

export function enterSpatialHome(screen:Element){
 return gsap.timeline().fromTo(nodes(screen,'.home-fold .copy,.home-fold .showcase,.office-links .office-link'),
  {opacity:0,y:16},{opacity:1,y:0,duration:.29,stagger:.038,ease:'power3.out',clearProps:'transform,opacity'})
}
