import { productCategoryName, themes, type Product } from '../domain/catalog'
import { detailPresentation } from '../domain/detailPresentation'
import { refreshStageContrast, usesLightStage } from './stageContrast'
import { cachedProductTheme, categoryBackdrop, detailAccentUsesDarkInk, extractProductTheme, type ExtractedTheme } from '../domain/productTheme'

export function createDetailBackdrop(stage: HTMLElement) {
 const jobs=new WeakMap<HTMLElement,AbortController>()
 const fades=new WeakMap<HTMLElement,Animation>()
 const reduce=matchMedia('(prefers-reduced-motion:reduce)')
 function paint(screen:HTMLElement,tone:string,theme:ExtractedTheme,source:string){
  screen.dataset.detailTone=theme.isLightBg?'milk':tone==='milk'?'default':tone
  screen.dataset.detailPalette=source
  if(theme.depthTint)screen.style.setProperty('--depth-pack-tint',theme.depthTint)
  else screen.style.removeProperty('--depth-pack-tint')
  if(theme.isLightBg){
   screen.dataset.detailBackdrop=theme.inner?'light-auto':'light-fixed'
   if(theme.inner)screen.style.setProperty('--detail-wash',theme.inner)
   else screen.style.removeProperty('--detail-wash')
   if(theme.outer)screen.style.setProperty('--detail-canvas',theme.outer)
   else screen.style.removeProperty('--detail-canvas')
   refreshStageContrast(screen)
   return
  }
  screen.dataset.detailBackdrop='dark'
  for(const key of ['inner','middle','outer'] as const)screen.style.setProperty('--dp-bg-'+key,theme.palette[key])
  screen.style.setProperty('--dp-bg-stop',theme.palette.stop+'%')
  screen.style.removeProperty('--detail-wash')
  screen.style.removeProperty('--detail-canvas')
  refreshStageContrast(screen)
 }
 function clear(screen:HTMLElement){
  jobs.get(screen)?.abort()
  jobs.delete(screen)
  fades.get(screen)?.cancel()
  fades.delete(screen)
  delete screen.dataset.paletteMixed
 }
 function show(screen:HTMLElement,product:Product){
  clear(screen)
  const job=new AbortController()
  jobs.set(screen,job)
  // Tone retains existing badge treatment only. The background never branches on name/SKU.
  const tone=detailPresentation(product).tone
  // Snapshot the accent per scene so the outgoing badge and button keep their color through the wave.
  const accent=themes[product.theme]?.[2]??themes[0][2]
  screen.style.setProperty('--detail-pack-accent',accent)
  screen.toggleAttribute('data-accent-dark-ink',detailAccentUsesDarkInk(accent))
  const url=product.image
  const cached=url?cachedProductTheme(url):undefined
  const fallback:ExtractedTheme={isLightBg:false,palette:categoryBackdrop(productCategoryName(product.cat))}
  function apply(theme:ExtractedTheme,source:string){
   if(job.signal.aborted)return
   const surface=screen.querySelector<HTMLElement>('.surface')
   if(screen.hasAttribute('data-site-reveal')){
    screen.addEventListener('detail-stage-ready',()=>apply(theme,source),{once:true,signal:job.signal})
    return
   }
   const previous=surface&&screen.isConnected?getComputedStyle(surface).background:null
   const wasLight=usesLightStage(screen)
   paint(screen,tone,theme,source)
   if(!surface||!previous||previous===getComputedStyle(surface).background||reduce.matches)return
   // Cold artwork may resolve after the wave. Dissolve from the old ambient paint
   // without remounting the card, changing focus, or restarting the stage timeline.
   screen.toggleAttribute('data-palette-mixed',wasLight!==usesLightStage(screen))
   const underlay=document.createElement('div')
   underlay.className='detail-bg-current'
   underlay.style.background=previous
   surface.before(underlay)
   const effect=surface.animate([{opacity:0},{opacity:1}],{duration:220,easing:'ease-out'})
   fades.set(screen,effect)
   const cleanup=()=>{underlay.remove();if(fades.get(screen)===effect){fades.delete(screen);delete screen.dataset.paletteMixed}}
   void effect.finished.then(cleanup,cleanup)
  }
  const keepCurrent=screen.isConnected&&!!screen.dataset.detailPalette&&url&&cached===undefined
  if(!keepCurrent)apply(cached??fallback,cached?'artwork':'category')
  if(!url||cached!==undefined)return
  void extractProductTheme(url).then(result=>{
   if(job.signal.aborted||stage.lastElementChild!==screen||screen.inert)return
   if(result)apply(result,'artwork')
   else if(keepCurrent)apply(fallback,'category')
  })
 }
 return {show,clear}
}
