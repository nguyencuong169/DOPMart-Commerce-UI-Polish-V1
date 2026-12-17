import { plain } from './catalog.ts'

export interface BackdropPalette {
 inner: string
 middle: string
 outer: string
 stop: number
}
export type ExtractedTheme = { hue:number; depthTint?:string } & (
 | { isLightBg: true; inner: string; outer: string }
 | { isLightBg: false; palette: BackdropPalette }
)

const hsl = (h: number, s: number, l: number) => `hsl(${h}, ${s}%, ${l}%)`
function dark(hue: number, saturation = 64, level = 22): BackdropPalette {
 return {
  inner:hsl(hue,saturation,level),
  middle:hsl(hue,Math.max(52,saturation-5),Math.round(level*.56)),
  outer:hsl(hue,Math.max(52,saturation-9),8),stop:59,
 }
}

/** One accent for the action, unit badge and glass rim. Keep a bright
 * accent on dark stages and a deep accent on pale stages. */
export function detailAccentForTheme(theme: Pick<ExtractedTheme, 'hue' | 'isLightBg'>):string {
 const saturation = theme.isLightBg ? .74 : .84
 const lightness = theme.isLightBg ? .28 : .66
 const a = saturation * Math.min(lightness, 1 - lightness)
 const channel = (n:number) => {
  const k = (n + theme.hue / 30) % 12
  const rgb = lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  return Math.round(255 * rgb).toString(16).padStart(2, '0')
 }
 return '#'+channel(0)+channel(8)+channel(4)
}

/** Pick the higher-contrast neutral ink for a solid sRGB hex accent. */
export function detailAccentUsesDarkInk(accent: string): boolean {
 const rgb = /^#([0-9a-f]{6})$/i.exec(accent)?.[1]
 if(!rgb)return false
 const linear = (i:number) => {
  const channel = parseInt(rgb.slice(i,i+2),16)/255
  return channel <= .04045 ? channel/12.92 : ((channel+.055)/1.055)**2.4
 }
 const luminance = .2126*linear(0)+.7152*linear(2)+.0722*linear(4)
 return luminance >= Math.sqrt(.05*1.05)-.05
}

export function categoryProductTheme(category: string): ExtractedTheme {
 const name=plain(category)
 const hue = /nuoc|uong|drink/.test(name) ? 217 :
  /keo|candy|gum/.test(name) ? 325 : /sua|dairy|milk/.test(name) ? 202 :
  /snack|banh|cake|chip|nut|hat|mi/.test(name) ? 32 : 188
 return { hue, isLightBg:false, palette:dark(hue) }
}

const radians=Math.PI/180
const distance=(a:number,b:number)=>Math.abs((a-b+540)%360-180)

interface Sample {hue:number; saturation:number; weight:number}

/** One sampler for all SKU/unit artwork. Area outweighs accents, and hue wraps at red. */
export function themeFromPixels(pixels: Uint8ClampedArray, fallbackHue = 202): ExtractedTheme | null {
 const bins=new Float64Array(36)
 const samples:Sample[]=[]
 let opaque=0,white=0,pale=0
 for(let i=0;i+3<pixels.length;i+=4){
  if(pixels[i+3]<200)continue
  opaque++
  const r=pixels[i]/255,g=pixels[i+1]/255,b=pixels[i+2]/255
  const high=Math.max(r,g,b),low=Math.min(r,g,b),diff=high-low,l=(high+low)/2
  const s=diff===0 ? 0 : diff/(1-Math.abs(2*l-1))
  const sector=diff===0 ? 0 : high===r ? (g-b)/diff : high===g ? (b-r)/diff+2 : (r-g)/diff+4
  const hue=(sector*60+360)%360
  if(l>.82&&s<.25)white++
  if(l>.68&&(s<.32||hue>=165&&hue<=245))pale++
  if(diff<.11||s<.25||l<.12||l>.93)continue
  // Each colored pixel contributes almost equally; a tiny saturated logo cannot beat the field.
  const weight=.75+.25*s
  samples.push({hue,saturation:s,weight})
  bins[Math.round(hue/10)%36]+=weight
 }
 if(!opaque)return null
 let seed=fallbackHue,best=0
 for(let i=0;i<36;i++){
  const score=bins[i]+.55*(bins[(i+35)%36]+bins[(i+1)%36])+.18*(bins[(i+34)%36]+bins[(i+2)%36])
  if(score>best){best=score;seed=i*10}
 }
 let x=0,y=0,strength=0,total=0
 for(const sample of samples){
  if(distance(sample.hue,seed)>27)continue
  x+=Math.cos(sample.hue*radians)*sample.weight
  y+=Math.sin(sample.hue*radians)*sample.weight
  strength+=sample.saturation*sample.weight
  total+=sample.weight
 }
 const hue=total ? (Math.round(Math.atan2(y,x)/radians)+360)%360 : fallbackHue
 // White packaging and cool pale paper are distinct from saturated yellow wraps.
 if(white/opaque>.55||(white/opaque>.12&&pale/opaque>.68)){
  const depthTint=hsl(hue,66,45)
  if(hue>=180&&hue<=228)return {hue,isLightBg:true,inner:'',outer:'',depthTint} // existing ice-blue surface tokens
  return {hue,isLightBg:true,inner:hsl(hue,48,93),outer:hsl(hue,48,89),depthTint}
 }
 if(!total)return null
 const saturation=Math.round(60+Math.min(1,strength/total)*28)
 // Equalize the apparent intensity across hue families, not just name-matched products.
 const luma=.2126*Math.max(0,Math.min(1,Math.abs(hue/60-3)-1))
  +.7152*Math.max(0,Math.min(1,2-Math.abs(hue/60-2)))
  +.0722*Math.max(0,Math.min(1,2-Math.abs(hue/60-4)))
 const level=Math.round(35-5*luma)
 return {hue,isLightBg:false,palette:dark(hue,saturation,level),depthTint:hsl(hue,saturation,70)}
}

/** Opaque packshots can carry a near-white shared photo background, not packaging. */
function discardPhotoMatte(pixels:Uint8ClampedArray,size:number,left:number,top:number,right:number,bottom:number){
 const matte=(i:number)=>pixels[i*4+3]>240&&Math.min(pixels[i*4],pixels[i*4+1],pixels[i*4+2])>=242
 const boundary:number[]=[]
 for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)
  if(y===top||y===bottom||x===left||x===right)boundary.push(y*size+x)
 if(boundary.filter(matte).length<boundary.length*.75)return
 const queue=boundary.filter(matte)
 for(let n=0;n<queue.length;n++){
  const i=queue[n],x=i%size,y=Math.floor(i/size)
  if(!matte(i))continue
  pixels[i*4+3]=0
  if(y>top)queue.push(i-size)
  if(y<bottom)queue.push(i+size)
  if(x>left)queue.push(i-1)
  if(x<right)queue.push(i+1)
 }
}

const sampleSize=32
const cache=new Map<string,{pending:Promise<ExtractedTheme|null>;result?:ExtractedTheme|null}>()
function sampleDecoded(image:HTMLImageElement){
 try{
  if(!image.naturalWidth||!image.naturalHeight)return null
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=sampleSize
  const context=canvas.getContext('2d')
  if(!context)return null
  const scale=sampleSize/Math.max(image.naturalWidth,image.naturalHeight)
  const w=Math.max(1,Math.round(image.naturalWidth*scale)),h=Math.max(1,Math.round(image.naturalHeight*scale))
  const x=Math.floor((sampleSize-w)/2),y=Math.floor((sampleSize-h)/2)
  context.drawImage(image,x,y,w,h)
  const pixels=context.getImageData(0,0,sampleSize,sampleSize).data
  discardPhotoMatte(pixels,sampleSize,x,y,x+w-1,y+h-1)
  return themeFromPixels(pixels)
 }catch{return null}
}
function sampleImage(url:URL):Promise<ExtractedTheme|null>{
 return new Promise(resolve=>{
  const image=new Image()
  image.fetchPriority='low'
  if(url.origin!==location.origin)image.crossOrigin='anonymous'
  function finish(result:ExtractedTheme|null){
   clearTimeout(timer)
   image.onload=image.onerror=null
   resolve(result)
  }
  const timer=setTimeout(()=>finish(null),4500)
  image.onerror=()=>finish(null)
  image.onload=()=>finish(sampleDecoded(image))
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
/** The shelf already has this image decoded. Reuse it when the browser allows canvas access. */
export function primeProductTheme(image:HTMLImageElement,url:string){
 const expected=absoluteImage(url)
 if(!expected||!image.complete||!image.naturalWidth||(image.currentSrc||image.src)!==expected.href)return
 if(cachedProductTheme(url))return
 if(expected.origin!==location.origin&&!image.crossOrigin)return
 const result=sampleDecoded(image)
 if(!result)return
 cache.set(expected.href,{pending:Promise.resolve(result),result})
 if(cache.size>256)cache.delete(cache.keys().next().value!)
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
