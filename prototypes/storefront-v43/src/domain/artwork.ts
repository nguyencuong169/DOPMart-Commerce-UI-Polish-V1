import { catalog } from './catalog.ts'

// The atlas coordinates align the bases of the product photographs.
const rects=[
 [77,7,360,422],[563,6,204,425],[901,8,374,420],[1356,8,339,420],
 [89,452,334,426],[560,452,211,427],[903,454,368,423],[1364,456,325,422],
 [123,1,776,1538],[98,20,246,457],[473,20,247,457],[828,20,247,457],
 [98,531,251,462],[472,532,250,461],[828,532,248,461],[1194,531,251,462],
 [126,6,173,500],[496,6,173,500],[866,6,175,500],[1236,6,174,500],
 [126,516,174,498],[496,516,175,498],[865,516,177,498],[1236,516,175,498]
]
export function packStyle(idx: number) {
 const productId = catalog[idx].id
 const i = idx >= 16 ? productId + 8 : productId
 const [x,y,w,h] = rects[i]
 const atlas = i < 8 ? 'snacks' : i === 8 ? 'classic' : i >= 16 ? 'bottles' : 'drinks'
 const [aw,ah] = i < 8 ? [1774,887] : i === 8 ? [1024,1536] : [1536,1024]
 return {atlas, style: {
  '--art-ratio': w/h,
  aspectRatio: w+'/'+h,
  backgroundSize: (aw/w*100)+'% '+(ah/h*100)+'%',
  backgroundPosition: (100*x/(aw-w))+'% '+(100*y/(ah-h))+'%',
 }}
}
