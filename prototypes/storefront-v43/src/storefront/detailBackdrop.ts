import { productCategoryName, type Product } from '../domain/catalog'
import { detailPresentation } from '../domain/detailPresentation'
import { cachedProductTheme, categoryBackdrop, extractProductTheme, presetProductTheme, type BackdropPalette } from '../domain/productTheme'

export function createDetailBackdrop(stage: HTMLElement) {
 const jobs=new WeakMap<HTMLElement,object>()
 function dark(screen:HTMLElement,tone:string,palette:BackdropPalette){
  screen.dataset.detailTone=tone
  screen.dataset.detailBackdrop='dark'
  screen.style.setProperty('--dp-bg-inner',palette.inner)
  screen.style.setProperty('--dp-bg-middle',palette.middle)
  screen.style.setProperty('--dp-bg-outer',palette.outer)
  screen.style.setProperty('--dp-bg-stop',palette.stop+'%')
  screen.style.removeProperty('--detail-wash')
  screen.style.removeProperty('--detail-canvas')
 }
 function light(screen:HTMLElement,extracted?:{inner:string;outer:string}){
  screen.dataset.detailTone='milk'
  screen.dataset.detailBackdrop=extracted?'light-auto':'light-fixed'
  if(extracted){
   screen.style.setProperty('--detail-wash',extracted.inner)
   screen.style.setProperty('--detail-canvas',extracted.outer)
  }else{
   screen.style.removeProperty('--detail-wash')
   screen.style.removeProperty('--detail-canvas')
  }
 }
 function show(screen:HTMLElement,product:Product){
  const job={}
  jobs.set(screen,job)
  const tone=detailPresentation(product).tone
  const preset=presetProductTheme(product,tone)
  if(preset){
   if(preset.isLightBg)light(screen)
   else dark(screen,preset.tone,preset.palette)
   return
  }
  const url=product.image
  const cached=url?cachedProductTheme(url):undefined
  if(cached?.isLightBg){light(screen,cached);return}
  dark(screen,tone,cached?.palette??categoryBackdrop(productCategoryName(product.cat)))
  if(!url||cached!==undefined)return
  void extractProductTheme(url).then(result=>{
   if(!result||jobs.get(screen)!==job||stage.lastElementChild!==screen||screen.inert)return
   if(result.isLightBg)light(screen,result)
   else dark(screen,tone,result.palette)
  })
 }
 return {show,clear:(screen:HTMLElement)=>jobs.delete(screen)}
}
