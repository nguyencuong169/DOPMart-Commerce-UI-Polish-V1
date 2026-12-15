// v43 framing metadata for the exact assets audited in the seeded catalog.
interface PhotoFrame { match:string; box:[number,number,number,number]; ratio:number; source?:string; outline?:string }
const frames:Readonly<Record<string,PhotoFrame>>=Object.freeze({
 "sku-00362": {match:"th-true-milk-it-duong-110",box:[0.3348,0.1793,0.6608,0.8157],ratio:1.15404,outline:"polygon(65.86% 21.21%,63.68% 20.20%,61.49% 18.43%,60.18% 18.43%,59.30% 17.93%,33.48% 20.71%,33.92% 42.68%,33.92% 71.72%,34.35% 78.28%,56.67% 81.31%,60.61% 81.06%,60.83% 80.30%,62.36% 79.80%,65.43% 77.53%,65.43% 22.73%)"},
 "sku-00058": {match:"th-true-milk-khong-duong-180",box:[0.3589,0.154,0.6389,0.8611],ratio:1.15404,outline:"polygon(59.30% 15.91%,54.70% 15.40%,35.89% 17.68%,36.11% 83.33%,54.05% 85.86%,57.33% 85.86%,63.24% 82.07%,63.24% 20.71%,63.68% 18.94%)"},
 "sku-00355": {match:"th-true-milk-it-duong-180",box:[0.3589,0.154,0.6411,0.8611],ratio:1.15404,outline:"polygon(59.30% 15.91%,54.70% 15.40%,35.89% 17.68%,35.89% 66.67%,36.32% 83.59%,53.83% 85.86%,57.77% 85.86%,63.24% 82.32%,63.24% 20.71%,63.68% 18.94%)"},
 "sku-05823": {match:"/uploads/products/sku-05823/packshot.webp",box:[0.071,0.073,0.94,0.931],ratio:1.0,source:new URL('../assets/catalog/products/05823.webp',import.meta.url).href,outline:"polygon(8.30% 8.70%,15.40% 7.30%,84.80% 7.90%,89.50% 11.50%,93.60% 18.10%,94.00% 80.10%,89.90% 91.60%,83.40% 93.10%,9.80% 93.10%,7.10% 85.70%)"},
 "sku-13828": {match:"/uploads/products/sku-13828/packshot.webp",box:[0.1182,0.0712,0.8803,0.9333],ratio:1.0,source:new URL('../assets/catalog/products/13828.webp',import.meta.url).href,outline:"polygon(17.12% 7.88%,15.91% 9.55%,15.45% 11.67%,16.06% 24.09%,15.15% 25.00%,13.79% 24.85%,13.94% 26.21%,11.82% 28.33%,11.82% 30.30%,13.33% 36.36%,17.12% 40.15%,17.73% 46.36%,18.64% 47.88%,20.30% 49.24%,20.30% 50.61%,18.79% 52.12%,18.18% 53.48%,18.03% 55.91%,14.24% 59.70%,13.79% 62.58%,14.09% 71.21%,15.45% 77.27%,16.52% 79.24%,19.70% 82.12%,20.15% 90.00%,16.97% 92.88%,21.97% 93.33%,22.42% 92.88%,31.67% 92.12%,32.12% 92.58%,71.21% 87.42%,79.70% 85.61%,79.70% 81.82%,80.00% 81.52%,82.42% 81.82%,83.03% 80.61%,85.15% 80.61%,85.45% 81.36%,86.06% 81.36%,85.76% 75.61%,87.27% 73.33%,88.03% 69.09%,87.88% 65.76%,87.27% 63.94%,87.12% 53.64%,86.36% 50.30%,84.85% 48.64%,84.85% 47.27%,86.21% 44.85%,84.24% 15.61%,83.33% 13.33%,81.97% 11.97%,79.85% 11.36%,55.45% 9.85%,53.33% 11.67%,52.12% 11.67%,50.00% 9.55%,48.03% 9.09%,20.15% 7.12%)"},
 "sku-04990": {match:"/uploads/products/sku-04990/pack.webp",box:[0.0547,0.1328,0.9453,0.8691],ratio:1.0},
 "sku-07617": {match:"/uploads/products/sku-07617/can.webp",box:[0.1895,0.0547,0.8125,0.9453],ratio:1.0},
 "sku-42276": {match:"/uploads/products/sku-42276/packshot.webp",box:[0.1328,0.0547,0.8691,0.9453],ratio:1.0},
 "sku-26078": {match:"/uploads/products/sku-26078/packshot.webp",box:[0.1172,0.0547,0.8828,0.9453],ratio:1.0},
 "sku-12880": {match:"/uploads/products/sku-12880/packshot.webp",box:[0.1797,0.0547,0.8203,0.9453],ratio:1.0},
 "sku-12255": {match:"/uploads/products/sku-12255/packshot.webp",box:[0.1328,0.0547,0.8691,0.9453],ratio:1.0},
 "sku-26122": {match:"/uploads/products/sku-26122/packshot.webp",box:[0.1465,0.0547,0.8555,0.9453],ratio:1.0},
 "sku-29031": {match:"/uploads/products/sku-29031/packshot.webp",box:[0.1797,0.0547,0.8223,0.9453],ratio:1.0},
 "sku-23352": {match:"/uploads/products/sku-23352/packshot.webp",box:[0.1562,0.0547,0.8457,0.9453],ratio:1.0},
 "sku-24908": {match:"/uploads/products/sku-24908/packshot.webp",box:[0.1426,0.0547,0.8574,0.9453],ratio:1.0},
 "sku-75708": {match:"/uploads/products/sku-75708/packshot.webp",box:[0.2676,0.0547,0.7324,0.9453],ratio:1.0},
 "sku-03188": {match:"/uploads/products/sku-03188/packshot.webp",box:[0.1816,0.0547,0.8184,0.9453],ratio:1.0},
 "sku-27976": {match:"/uploads/products/sku-27976/packshot.webp",box:[0.1864,0.0712,0.8182,0.9348],ratio:1.0,source:new URL('../assets/catalog/products/27976.webp',import.meta.url).href,outline:"polygon(18.64% 7.42%,18.64% 18.33%,20.15% 24.55%,23.94% 66.36%,23.03% 78.03%,20.30% 91.82%,21.21% 92.42%,27.27% 92.88%,35.61% 92.42%,42.88% 92.42%,47.12% 92.88%,52.88% 92.42%,60.91% 93.48%,61.21% 92.42%,63.03% 92.12%,71.97% 92.42%,80.30% 91.67%,81.82% 88.03%,80.15% 83.79%,77.73% 80.30%,78.03% 77.27%,77.42% 69.55%,77.73% 57.27%,77.12% 54.39%,77.42% 50.61%,76.97% 45.61%,78.79% 33.64%,78.79% 24.09%,80.15% 19.09%,81.67% 15.91%,81.82% 8.03%,81.06% 7.27%,80.00% 7.88%,78.94% 7.88%,78.33% 7.27%,77.27% 7.88%,76.21% 7.88%,75.61% 7.27%,74.55% 7.88%,73.64% 7.88%,72.88% 7.27%,71.82% 7.88%,70.76% 7.88%,70.15% 7.27%,69.09% 7.88%,68.18% 7.88%,67.42% 7.27%,66.36% 7.88%,65.45% 7.88%,64.85% 7.27%,63.79% 7.88%,62.88% 7.88%,62.12% 7.27%,61.06% 7.88%,60.15% 7.88%,59.39% 7.27%,58.33% 7.88%,57.42% 7.88%,56.67% 7.27%,55.61% 7.88%,54.55% 7.88%,53.94% 7.27%,52.88% 7.88%,51.97% 7.88%,51.36% 7.27%,50.30% 7.88%,49.24% 7.88%,48.33% 7.27%,47.58% 7.88%,46.67% 7.88%,45.76% 7.12%,45.00% 7.88%,43.94% 7.88%,43.33% 7.42%,41.21% 7.88%,40.15% 7.27%,39.39% 7.88%,37.27% 7.42%,36.82% 8.03%,35.61% 8.03%,35.15% 7.27%,34.24% 7.88%,33.03% 7.88%,32.42% 7.27%,31.52% 7.88%,30.30% 7.88%,29.39% 7.27%,28.64% 8.03%,27.73% 8.03%,26.97% 7.27%,25.91% 7.88%,23.94% 7.27%,23.33% 8.03%,22.27% 8.03%,21.67% 7.27%,20.61% 7.88%)"},
 "sku-27990": {match:"/uploads/products/sku-27990/packshot.webp",box:[0.1652,0.0712,0.8364,0.9333],ratio:1.0,source:new URL('../assets/catalog/products/27990.webp',import.meta.url).href,outline:"polygon(16.82% 7.12%,16.82% 16.97%,17.58% 18.03%,20.76% 26.67%,22.27% 29.70%,21.67% 45.61%,21.67% 59.85%,22.58% 75.30%,19.85% 79.70%,17.58% 84.55%,16.52% 88.03%,16.52% 92.42%,19.24% 92.88%,34.39% 92.73%,52.58% 93.33%,54.24% 92.88%,72.42% 92.58%,83.33% 91.82%,83.64% 89.39%,82.88% 84.39%,81.21% 78.48%,77.58% 68.79%,78.79% 52.42%,78.64% 42.73%,77.73% 30.91%,80.61% 24.70%,82.42% 18.79%,83.03% 13.79%,83.03% 7.58%,62.73% 7.12%,39.85% 7.12%,38.48% 7.42%)"},
 "sku-27983": {match:"/uploads/products/sku-27983/packshot.webp",box:[0.1621,0.0667,0.8379,0.9333],ratio:1.0,source:new URL('../assets/catalog/products/27983.webp',import.meta.url).href,outline:"polygon(16.67% 6.67%,16.67% 16.67%,17.42% 17.73%,22.12% 29.39%,21.52% 59.70%,22.42% 75.30%,19.85% 79.39%,17.12% 85.30%,16.21% 89.09%,16.21% 92.27%,18.94% 92.88%,52.73% 93.33%,53.03% 93.03%,70.76% 92.73%,83.48% 91.97%,83.79% 88.18%,83.03% 83.94%,81.21% 77.73%,77.88% 68.94%,78.94% 55.30%,78.79% 42.12%,77.88% 30.61%,80.76% 24.39%,82.73% 18.18%,83.18% 14.85%,83.18% 7.12%,80.91% 6.82%,36.06% 6.97%,31.97% 6.67%,28.48% 6.97%,28.03% 6.67%)"},
 "sku-26191": {match:"/uploads/products/sku-26191/packshot.webp",box:[0.1699,0.0547,0.832,0.9453],ratio:1.0},
 "sku-09943": {match:"/uploads/products/sku-09943/packshot.webp",box:[0.175,0.0517,0.825,0.96],ratio:1.0,source:new URL('../assets/catalog/products/09943.webp',import.meta.url).href,outline:"polygon(18.00% 5.17%,17.83% 7.83%,20.17% 17.67%,20.83% 24.67%,21.83% 29.33%,22.83% 37.17%,22.83% 40.83%,23.67% 44.67%,23.67% 48.67%,18.17% 87.00%,17.50% 93.50%,17.83% 94.83%,19.67% 94.83%,19.83% 96.00%,20.33% 95.83%,20.50% 94.83%,40.83% 94.83%,41.00% 96.00%,41.33% 94.83%,42.50% 94.83%,42.67% 96.00%,42.83% 94.83%,82.17% 94.83%,82.50% 93.67%,82.00% 87.50%,76.50% 49.83%,77.17% 37.67%,79.83% 18.50%,80.50% 16.67%,81.50% 9.83%,82.50% 7.00%,82.17% 5.33%)"},
 "sku-00341": {match:"/uploads/products/sku-00341/packshot.webp",box:[0.2133,0.03,0.7833,0.9733],ratio:1.0,source:new URL('../assets/catalog/products/00341.png',import.meta.url).href},
 "sku-00334": {match:"/uploads/products/sku-00334/packshot.webp",box:[0.2133,0.03,0.7833,0.9733],ratio:1.0,source:new URL('../assets/catalog/products/00334.png',import.meta.url).href},
 "sku-00457": {match:"/uploads/products/sku-00457/packshot.webp",box:[0.2133,0.03,0.7833,0.9733],ratio:1.0,source:new URL('../assets/catalog/products/00457.png',import.meta.url).href},
 "sku-20219": {match:"/uploads/products/sku-20219/packshot.webp",box:[0.2133,0.03,0.7833,0.9733],ratio:1.0,source:new URL('../assets/catalog/products/20219.png',import.meta.url).href},
 "sku-80022": {match:"/uploads/products/sku-80022/packshot.webp",box:[0.2379,0.0697,0.7652,0.9394],ratio:1.0,source:new URL('../assets/catalog/products/80022.webp',import.meta.url).href,outline:"polygon(33.33% 7.88%,32.27% 9.09%,31.06% 14.09%,31.36% 20.45%,30.15% 21.36%,30.15% 24.39%,25.15% 29.24%,24.09% 32.27%,23.79% 84.39%,26.36% 88.18%,29.85% 91.36%,31.36% 92.27%,34.85% 93.03%,37.88% 93.18%,38.79% 93.64%,53.79% 93.94%,62.27% 93.64%,65.00% 92.58%,69.24% 92.27%,72.58% 89.55%,73.03% 88.33%,75.00% 86.36%,75.91% 82.27%,76.52% 33.18%,76.21% 30.76%,75.45% 29.24%,70.76% 24.70%,70.76% 21.36%,70.00% 20.45%,70.15% 19.09%,72.88% 19.24%,73.18% 18.94%,73.18% 13.79%,69.85% 12.42%,69.24% 9.55%,67.88% 8.03%,65.61% 8.18%,63.18% 7.58%,55.45% 6.97%,42.88% 7.12%,36.52% 8.03%)"},
 "sku-23291": {match:"/uploads/products/sku-23291/packshot.webp",box:[0.1465,0.0547,0.8555,0.9453],ratio:1.0},
 "sku-22348": {match:"/uploads/products/sku-22348/packshot.webp",box:[0.1484,0.0547,0.8535,0.9453],ratio:1.0},
})

// Seeded base-unit photos may have a backdrop; clip their original silhouette
// without changing the file or using the multipack replacement for a single.
const singles:Readonly<Record<string,PhotoFrame>>=Object.freeze({
 "sku-00058": {match:"/uploads/products/sku-00058/box.webp",box:[.3275,.075,.67625,.88875],ratio:1},
 "sku-00355": {match:"/uploads/products/sku-00355/box.webp",box:[.3225,.065,.68125,.90375],ratio:1},
 "sku-04990": {match:"/uploads/products/sku-04990/can.jpg",box:[.337,.089,.662,.939],ratio:1,
  outline:"polygon(34.5% 12.7%,36.2% 10.1%,40% 9.1%,45% 8.9%,54% 8.9%,60% 9.4%,64% 11%,65.5% 13.1%,65.5% 15.1%,66.2% 18%,65.2% 85%,64.2% 90%,61.1% 92.3%,56.7% 93.5%,47% 93.9%,40.5% 93.2%,36.7% 91.4%,34.7% 88.2%,33.7% 18.4%,34.7% 15.1%)"},
 "sku-05823": {match:"/uploads/products/sku-05823/cup.jpg",box:[.12,.179,.884,.84],ratio:1,
  outline:"polygon(12% 28.3%,12.3% 26.8%,13.7% 25.1%,29.5% 22.2%,48% 19.9%,63% 18%,67.5% 17.9%,70% 19.1%,73.3% 22.2%,79% 29%,87% 41%,88.4% 43.9%,88.2% 46.1%,86% 47.8%,78.4% 49.1%,76% 61.5%,74% 72.7%,71.6% 77.2%,67.1% 79.9%,59% 82.2%,50% 83.7%,45% 84%,39.5% 83.5%,35% 82.1%,31% 79.5%,27.8% 75.5%,25.7% 70.7%,24.1% 62.7%,22.2% 49.5%,19.9% 44%,16.4% 37.4%,12.7% 30.8%)"},
 "sku-13828": {match:"/uploads/products/sku-13828/cup.jpg",box:[.156,.182,.852,.891],ratio:1,
  outline:"polygon(18% 24%,19.2% 20.7%,22.3% 18.8%,26.4% 18.2%,71% 18.2%,78.5% 18.6%,80.7% 20.8%,81.7% 25%,83.2% 33%,85.2% 49%,85% 53.5%,83% 55.9%,77.9% 58%,75.9% 71.1%,74% 79.4%,72.2% 82.7%,68.3% 85.3%,62.5% 87.4%,55.8% 88.7%,49.6% 89.1%,41.5% 88.4%,34% 86.2%,29.3% 83.3%,25.7% 78.7%,24% 72%,21.8% 57.7%,17% 55.4%,15.6% 53.2%,15.9% 49.1%,16.3% 42%,17% 31%)"},
})

const matchesPhoto=(frame:PhotoFrame,photo:string)=>frame.match.startsWith('/')
 ?photo.endsWith(frame.match):photo.includes('/'+frame.match)

export function productStudioFrame(sku:string|undefined, currentImage:string|undefined) {
 if(!sku||!currentImage||!Object.hasOwn(frames,sku))return
 const single=Object.hasOwn(singles,sku)?singles[sku]:undefined
 const frame=single&&matchesPhoto(single,currentImage)?single:frames[sku]
 if(!matchesPhoto(frame,currentImage))return
 const [x0,y0,x1,y1]=frame.box
 // Fit the real silhouette in the existing square art slot, with a shared baseline.
 // Tall cartons and wide multipacks keep their aspect ratios; no label is stretched.
 const h=Math.min(.86/(y1-y0),.91/((x1-x0)*frame.ratio)),w=h*frame.ratio
 const pct=(n:number)=>(100*n).toFixed(3)+'%'
 return {src:frame.source??currentImage,style:{
  width:pct(w),height:pct(h),left:pct(.5-(x0+x1)*w/2),top:pct(.94-y1*h),
  clipPath:frame.outline,
 }}
}
