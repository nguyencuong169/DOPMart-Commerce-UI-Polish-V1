import type { ArtworkBox } from "./productGround"

// v43 framing metadata for the exact assets audited in the seeded catalog.
interface PhotoFrame { match:string; box:[number,number,number,number]; ratio:number; alphaFoot?:number; outline?:string }
const frames:Readonly<Record<string,PhotoFrame>>=Object.freeze({
 "sku-13828": {match:"/uploads/products/sku-13828/studio-product.webp",alphaFoot:0.90000,box:[0.13375,0.07750,0.86500,0.90500],ratio:1},
 "sku-20219": {match:"/uploads/products/sku-20219/studio-product.webp",alphaFoot:0.97802,box:[0.25625,0.08250,0.74125,0.88375],ratio:1},
 "sku-27976": {match:"/uploads/products/sku-27976/studio-product.webp",alphaFoot:0.97209,box:[0.19625,0.07750,0.80250,0.90500],ratio:1},
 "sku-27983": {match:"/uploads/products/sku-27983/studio-product.webp",alphaFoot:0.96680,box:[0.17750,0.07750,0.82375,0.90500],ratio:1},
 "sku-27990": {match:"/uploads/products/sku-27990/studio-product.webp",alphaFoot:0.96680,box:[0.17625,0.07750,0.82250,0.90500],ratio:1},
 "sku-80022": {match:"/uploads/products/sku-80022/studio-product.webp",alphaFoot:0.95933,box:[0.24750,0.07750,0.75000,0.90500],ratio:1},
 "sku-00341": {match:"/uploads/products/sku-00341/studio-product.webp",alphaFoot:0.94434,box:[0.25375,0.07625,0.74375,0.88375],ratio:1},
 "sku-00334": {match:"/uploads/products/sku-00334/studio-product.webp",alphaFoot:0.94336,box:[0.25375,0.07625,0.74375,0.88375],ratio:1},
 "sku-00457": {match:"/uploads/products/sku-00457/studio-product.webp",alphaFoot:0.94629,box:[0.25375,0.07625,0.74375,0.88375],ratio:1},
 "sku-05823": {match:"/uploads/products/sku-05823/studio-product.webp",alphaFoot:0.90625,box:[0.08000,0.07625,0.91875,0.90625],ratio:1},
 "sku-09943": {match:"/uploads/products/sku-09943/studio-product.webp",alphaFoot:0.96777,box:[0.20250,0.07625,0.79750,0.90625],ratio:1},
 "sku-04990": {match:"/uploads/products/sku-04990/pack.webp",alphaFoot:0.86719,box:[0.0547,0.1328,0.9453,0.8691],ratio:1.0},
 "sku-07617": {match:"/uploads/products/sku-07617/can.webp",alphaFoot:0.97847,box:[0.1895,0.0547,0.8125,0.9453],ratio:1.0},
 "sku-42276": {match:"/uploads/products/sku-42276/packshot.webp",alphaFoot:0.96582,box:[0.1328,0.0547,0.8691,0.9453],ratio:1.0},
 "sku-26078": {match:"/uploads/products/sku-26078/packshot.webp",alphaFoot:0.95605,box:[0.1172,0.0547,0.8828,0.9453],ratio:1.0},
 "sku-12880": {match:"/uploads/products/sku-12880/packshot.webp",alphaFoot:0.97847,box:[0.1797,0.0547,0.8203,0.9453],ratio:1.0},
 "sku-12255": {match:"/uploads/products/sku-12255/packshot.webp",alphaFoot:0.95996,box:[0.1328,0.0547,0.8691,0.9453],ratio:1.0},
 "sku-26122": {match:"/uploads/products/sku-26122/packshot.webp",alphaFoot:0.97847,box:[0.1465,0.0547,0.8555,0.9453],ratio:1.0},
 "sku-29031": {match:"/uploads/products/sku-29031/packshot.webp",alphaFoot:0.97289,box:[0.1797,0.0547,0.8223,0.9453],ratio:1.0},
 "sku-23352": {match:"/uploads/products/sku-23352/packshot.webp",alphaFoot:0.98086,box:[0.1562,0.0547,0.8457,0.9453],ratio:1.0},
 "sku-24908": {match:"/uploads/products/sku-24908/packshot.webp",alphaFoot:0.95410,box:[0.1426,0.0547,0.8574,0.9453],ratio:1.0},
 "sku-75708": {match:"/uploads/products/sku-75708/packshot.webp",alphaFoot:0.96777,box:[0.2676,0.0547,0.7324,0.9453],ratio:1.0},
 "sku-03188": {match:"/uploads/products/sku-03188/packshot.webp",alphaFoot:0.95898,box:[0.1816,0.0547,0.8184,0.9453],ratio:1.0},
 "sku-26191": {match:"/uploads/products/sku-26191/packshot.webp",alphaFoot:0.96680,box:[0.1699,0.0547,0.832,0.9453],ratio:1.0},
 "sku-23291": {match:"/uploads/products/sku-23291/packshot.webp",alphaFoot:0.96680,box:[0.1465,0.0547,0.8555,0.9453],ratio:1.0},
 "sku-22348": {match:"/uploads/products/sku-22348/packshot.webp",alphaFoot:0.96582,box:[0.1484,0.0547,0.8535,0.9453],ratio:1.0},
})

// Seeded base-unit photos may have a backdrop; clip their original silhouette
// without changing the file or using the multipack replacement for a single.
const singles:Readonly<Record<string,PhotoFrame>>=Object.freeze({
 "sku-00058": {match:"/uploads/products/sku-00058/box.webp",alphaFoot:0.98166,box:[.3275,.075,.67625,.88875],ratio:1},
 "sku-00355": {match:"/uploads/products/sku-00355/box.webp",alphaFoot:0.97852,box:[.3225,.065,.68125,.90375],ratio:1},
 "sku-00362": {match:"/uploads/products/sku-00362/box.webp",alphaFoot:0.93848,box:[.2575,.07625,.74,.905],ratio:1},
 "sku-04990": {match:"/uploads/products/sku-04990/can.jpg",box:[.337,.089,.662,.939],ratio:1,
  outline:"polygon(34.5% 12.7%,36.2% 10.1%,40% 9.1%,45% 8.9%,54% 8.9%,60% 9.4%,64% 11%,65.5% 13.1%,65.5% 15.1%,66.2% 18%,65.2% 85%,64.2% 90%,61.1% 92.3%,56.7% 93.5%,47% 93.9%,40.5% 93.2%,36.7% 91.4%,34.7% 88.2%,33.7% 18.4%,34.7% 15.1%)"},
 "sku-05823": {match:"/uploads/products/sku-05823/cup.jpg",box:[.12,.179,.884,.84],ratio:1,
  outline:"polygon(12% 28.3%,12.3% 26.8%,13.7% 25.1%,29.5% 22.2%,48% 19.9%,63% 18%,67.5% 17.9%,70% 19.1%,73.3% 22.2%,79% 29%,87% 41%,88.4% 43.9%,88.2% 46.1%,86% 47.8%,78.4% 49.1%,76% 61.5%,74% 72.7%,71.6% 77.2%,67.1% 79.9%,59% 82.2%,50% 83.7%,45% 84%,39.5% 83.5%,35% 82.1%,31% 79.5%,27.8% 75.5%,25.7% 70.7%,24.1% 62.7%,22.2% 49.5%,19.9% 44%,16.4% 37.4%,12.7% 30.8%)"},
 "sku-13828": {match:"/uploads/products/sku-13828/cup.jpg",box:[.156,.182,.852,.891],ratio:1,
  outline:"polygon(18% 24%,19.2% 20.7%,22.3% 18.8%,26.4% 18.2%,71% 18.2%,78.5% 18.6%,80.7% 20.8%,81.7% 25%,83.2% 33%,85.2% 49%,85% 53.5%,83% 55.9%,77.9% 58%,75.9% 71.1%,74% 79.4%,72.2% 82.7%,68.3% 85.3%,62.5% 87.4%,55.8% 88.7%,49.6% 89.1%,41.5% 88.4%,34% 86.2%,29.3% 83.3%,25.7% 78.7%,24% 72%,21.8% 57.7%,17% 55.4%,15.6% 53.2%,15.9% 49.1%,16.3% 42%,17% 31%)"},
})

const cleanRedBull:PhotoFrame={match:'/uploads/products/sku-04990/can.webp',alphaFoot:0.92578,box:[.22375,.0775,.77625,.905],ratio:1}

// The seeded JPEGs are still valid DB paths on installations that have not
// synced WebPs. Clip only these exact originals; never substitute a frontend file.
const legacyMilk:Readonly<Record<string,PhotoFrame>>=Object.freeze({
 "sku-00058": {match:"/uploads/products/sku-00058/box.jpg",box:[0.36914,0.16992,0.65918,0.86133],ratio:1,outline:"polygon(36.914% 18.164%,38.086% 17.676%,45.801% 16.992%,57.422% 17.090%,63.477% 17.285%,65.918% 18.555%,65.918% 81.738%,62.598% 86.133%,37.109% 85.449%)"},
 "sku-00355": {match:"/uploads/products/sku-00355/box.jpg",box:[0.34668,0.12500,0.66602,0.89746],ratio:1,outline:"polygon(34.668% 18.457%,36.133% 16.504%,40.137% 12.695%,41.309% 12.500%,66.504% 13.477%,66.602% 84.766%,61.230% 89.746%,35.254% 88.086%)"},
 "sku-00362": {match:"/uploads/products/sku-00362/box.jpg",box:[0.28906,0.14844,0.71582,0.87793],ratio:1,outline:"polygon(28.906% 17.578%,29.492% 16.797%,38.184% 14.844%,54.980% 15.039%,70.117% 15.625%,71.582% 16.211%,70.898% 81.348%,63.086% 87.793%,29.785% 84.668%)"},
})

const matchesPhoto=(frame:PhotoFrame,photo:string)=>photo.endsWith(frame.match)

export function legacyMilkStudioFrame(sku:string|undefined, currentImage:string|undefined) {
 const frame=sku&&Object.hasOwn(legacyMilk,sku)?legacyMilk[sku]:undefined
 return frame&&currentImage&&matchesPhoto(frame,currentImage)?fitPhoto(frame,currentImage):undefined
}

export function productStudioFrame(sku:string|undefined, currentImage:string|undefined) {
 if(!sku||!currentImage)return
 const legacy=legacyMilkStudioFrame(sku,currentImage)
 if(legacy)return legacy
 const single=Object.hasOwn(singles,sku)?singles[sku]:undefined
 const frame=sku==='sku-04990'&&matchesPhoto(cleanRedBull,currentImage)?cleanRedBull
  :single&&matchesPhoto(single,currentImage)?single:Object.hasOwn(frames,sku)?frames[sku]:undefined
 if(!frame||!matchesPhoto(frame,currentImage))return
 return fitPhoto(frame,currentImage)
}

/** Fit the full silhouette sampled in a square contain canvas, not the
 * old merchandising crop. Keep the existing stage size and floor baseline. */
export function measuredStudioFrame(src:string,box:ArtworkBox,ratio:number,edge?:number) {
 const w=Math.min(1,ratio),h=Math.min(1,1/ratio)
 const left=(1-w)/2,top=(1-h)/2
 return fitPhoto({match:src,ratio,box:[
  (box.left-left)/w,(box.top-top)/h,
  (box.left+box.width-left)/w,(box.top+box.height-top)/h,
 ]},src,edge)
}

function fitPhoto(frame:PhotoFrame,currentImage:string,edge?:number) {
 const [x0,y0,x1,y1]=frame.box
 // Fit the real silhouette in the existing square art slot, with a shared baseline.
 // Tall cartons and wide multipacks keep their aspect ratios; no label is stretched.
 const width=(x1-x0)*frame.ratio,height=y1-y0
 const h=edge===undefined?Math.min(.86/height,.91/width):edge/Math.max(width,height)
 const w=h*frame.ratio
 const pct=(n:number)=>(100*n).toFixed(3)+'%'
 // The framing box controls size, not where the opaque pixels end.
 // Project the audited alpha foot through that crop without moving the art.
 const groundY=Math.min(1,.94+((frame.alphaFoot??y1)-y1)*h)
 const artWidth=(x1-x0)*w,artHeight=.94-((.94-y1*h)+y0*h)
 return {src:currentImage,groundY,groundWidth:artWidth,
  artworkBox:{left:.5-artWidth/2,top:.94-artHeight,width:artWidth,height:artHeight},
  style:{
  width:pct(w),height:pct(h),left:pct(.5-(x0+x1)*w/2),top:pct(.94-y1*h),
  clipPath:frame.outline,
 }}
}
