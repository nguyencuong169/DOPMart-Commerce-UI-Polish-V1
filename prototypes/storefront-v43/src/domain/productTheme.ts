import { plain, type Product } from './catalog.ts'

export interface BackdropPalette {
 inner: string
 middle: string
 outer: string
 stop: number
}
export type ExtractedTheme =
 | { isLightBg: true; inner: string; outer: string }
 | { isLightBg: false; palette: BackdropPalette }

const hsl = (h: number, s: number, l: number) => `hsl(${h}, ${s}%, ${l}%)`
const dark = (h: number): BackdropPalette => ({
 inner:hsl(h,58,22), middle:hsl(h,60,13), outer:hsl(h,62,8), stop:59,
})
// Product-specific studio canvases. Commerce colours remain untouched.
const presets = {
 bull:{inner:'#16306B',middle:'#0B193D',outer:'#060E24',stop:58},
 amber:{inner:'#0D4B52',middle:'#072B31',outer:'#04191D',stop:60},
 berry:dark(274),
 lime:dark(155),
 strawberry:dark(335),
} satisfies Record<string,BackdropPalette>

export function presetProductTheme(product: Pick<Product,'name'|'sourceId'>, tone: string) {
 if(tone==='milk'||product.sourceId==='sku-00355'||product.sourceId==='sku-00362')return {tone:'milk' as const, isLightBg:true as const}
 const name=plain(product.name)
 const preset = tone==='bull'||product.sourceId==='sku-04990' ? 'bull' :
  tone==='amber'||product.sourceId==='sku-03188' ? 'amber' :
  product.sourceId==='sku-00334'||/\bxylitol.*\b(?:viet quat|blueberry)\b/.test(name) ? 'berry' :
  product.sourceId==='sku-00341'||/\bxylitol.*\b(?:chanh|lime)\b/.test(name) ? 'lime' :
  product.sourceId==='sku-00457'||/\bxylitol.*\b(?:dau|strawberry)\b/.test(name) ? 'strawberry' : null
 return preset ? {tone:preset,isLightBg:false as const,palette:presets[preset]} : null
}

export function categoryBackdrop(category: string): BackdropPalette {
 const name=plain(category)
 const hue = /nuoc|uong|drink/.test(name) ? 217 :
  /keo|candy|gum/.test(name) ? 325 : /sua|dairy|milk/.test(name) ? 202 :
  /snack|banh|cake|chip|nut|hat|mi/.test(name) ? 32 : 188
 return dark(hue)
}

// Saturated midtones carry the package colour; bucket smoothing wraps red at 0°.
export function themeFromPixels(pixels: Uint8ClampedArray, fallbackHue = 202): ExtractedTheme | null {
 const bins = new Float64Array(36)
 let opaque=0, white=0
 for(let i=0;i+3<pixels.length;i+=4){
  if(pixels[i+3]<200)continue
  opaque++
  const r=pixels[i]/255,g=pixels[i+1]/255,b=pixels[i+2]/255
  const high=Math.max(r,g,b),low=Math.min(r,g,b),diff=high-low,l=(high+low)/2
  const s=diff===0 ? 0 : diff/(1-Math.abs(2*l-1))
  if(l>.82&&s<.25)white++
  if(s<.25||l<.10||l>.90)continue
  const sector=high===r ? (g-b)/diff : high===g ? (b-r)/diff+2 : (r-g)/diff+4
  const hue=(sector*60+360)%360
  // Weight by saturation, while avoiding tiny saturated logos overwhelming the wrapper.
  bins[Math.round(hue/10)%36]+=s*s
 }
 if(!opaque)return null
 let hue=fallbackHue,best=0
 for(let i=0;i<36;i++){
  const score=bins[i]+.5*(bins[(i+35)%36]+bins[(i+1)%36])
  if(score>best){best=score;hue=i*10}
 }
 return white/opaque>.55
  ? {isLightBg:true,inner:hsl(hue,48,92),outer:hsl(hue,48,88)}
  : best>0 ? {isLightBg:false,palette:dark(hue)} : null
}

const sampleSize = 32
const cache = new Map<string,{pending:Promise<ExtractedTheme|null>;result?:ExtractedTheme|null}>()
function sampleImage(url: URL): Promise<ExtractedTheme|null> {
 return new Promise(resolve=>{
  const image = new Image()
  if(url.origin!==location.origin)image.crossOrigin='anonymous'
  function finish(result: ExtractedTheme|null){
   clearTimeout(timer)
   image.onload=image.onerror=null
   resolve(result)
  }
  const timer=setTimeout(()=>finish(null),4500)
  image.onerror=()=>finish(null)
  image.onload=()=>{
   try{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=sampleSize
    const context=canvas.getContext('2d')
    if(!context||!image.naturalWidth||!image.naturalHeight){finish(null);return}
    const scale=sampleSize/Math.max(image.naturalWidth,image.naturalHeight)
    const w=Math.max(1,image.naturalWidth*scale),h=Math.max(1,image.naturalHeight*scale)
    context.drawImage(image,(sampleSize-w)/2,(sampleSize-h)/2,w,h)
    finish(themeFromPixels(context.getImageData(0,0,sampleSize,sampleSize).data))
   }catch{finish(null)}
  }
  image.src=url.href
 })
}
function absoluteImage(imageUrl: string) {
 try {
  const url=new URL(imageUrl,location.href)
  return /^https?:$/.test(url.protocol)?url:null
 }catch{return null}
}
export function cachedProductTheme(imageUrl: string) {
 const url=absoluteImage(imageUrl)
 return url?cache.get(url.href)?.result:undefined
}
export function extractProductTheme(imageUrl: string): Promise<ExtractedTheme|null> {
 const url=absoluteImage(imageUrl)
 if(!url)return Promise.resolve(null)
 const existing=cache.get(url.href)
 if(existing){
  cache.delete(url.href)
  cache.set(url.href,existing)
  return existing.pending
 }
 const entry:{pending:Promise<ExtractedTheme|null>;result?:ExtractedTheme|null}={pending:sampleImage(url)}
 cache.set(url.href,entry)
 if(cache.size>256)cache.delete(cache.keys().next().value!)
 void entry.pending.then(result=>{
  entry.result=result
  // Retry a temporarily unavailable image later, but not on each arrow click.
  if(!result)setTimeout(()=>{if(cache.get(url.href)===entry)cache.delete(url.href)},30_000)
 })
 return entry.pending
}
