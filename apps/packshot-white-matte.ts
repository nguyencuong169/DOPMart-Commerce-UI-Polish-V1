// Display-only alpha mask for opaque, plain-white packshot backgrounds.
// The source and colour of the packaging are never overwritten. Never mask
// photos already containing transparency or photos without a white border.
export function whiteMatteMask(data:Uint8ClampedArray,w:number,h:number):Uint8ClampedArray|undefined {
  if(w<8||h<8||data.length!==w*h*4)return;
  const white=(i:number)=>{const p=i*4;return data[p]>=245&&data[p+1]>=245&&data[p+2]>=245};
  for(let i=3;i<data.length;i+=4)if(data[i]<250)return;
  const border:number[]=[];
  for(let x=0;x<w;x++)border.push(x,(h-1)*w+x);
  for(let y=1;y<h-1;y++)border.push(y*w,y*w+w-1);
  if(!border.every(white))return;
  const seen=new Uint8Array(w*h), queue=new Int32Array(w*h);
  let end=0,head=0;
  function visit(i:number){if(!seen[i]&&white(i)){seen[i]=1;queue[end++]=i}}
  border.forEach(visit);
  while(head<end){
    const i=queue[head++],x=i%w,y=Math.floor(i/w);
    if(x>0)visit(i-1);if(x<w-1)visit(i+1);if(y>0)visit(i-w);if(y<h-1)visit(i+w);
  }
  // A mostly white or almost full-frame photo is ambiguous. Keep the source.
  if(end<w*h*.12||end>w*h*.88)return;
  // A large border-connected white region inside the coloured silhouette
  // can be the actual white carton or label. Do not guess at its outline.
  let left=w,right=-1,top=h,bottom=-1;
  for(let i=0;i<seen.length;i++)if(!seen[i]){
    const x=i%w,y=Math.floor(i/w);
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  let interiorWhite=0;
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)interiorWhite+=seen[y*w+x];
  if(interiorWhite>.2*(right-left+1)*(bottom-top+1))return;
  const mask=new Uint8ClampedArray(data.length);
  for(let i=0;i<seen.length;i++){
    const p=i*4;mask[p]=mask[p+1]=mask[p+2]=255;mask[p+3]=seen[i]?0:255;
  }
  return mask;
}

const cache=new Map<string,Promise<string|undefined>>();
export function packshotMatte(image:HTMLImageElement):Promise<string|undefined> {
  const src=image.currentSrc||image.src;
  if(!src||!image.naturalWidth)return Promise.resolve(undefined);
  const prior=cache.get(src);if(prior)return prior;
  function sample(photo:HTMLImageElement){
    try {
      const canvas=document.createElement('canvas'),scale=Math.min(1,384/Math.max(photo.naturalWidth,photo.naturalHeight));
      canvas.width=Math.max(1,Math.round(photo.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(photo.naturalHeight*scale));
      const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return;
      ctx.drawImage(photo,0,0,canvas.width,canvas.height);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      const mask=whiteMatteMask(pixels.data,canvas.width,canvas.height);if(!mask)return;
      pixels.data.set(mask);ctx.putImageData(pixels,0,0);return canvas.toDataURL('image/png');
    } catch {return undefined;}
  }
  const result= new URL(src,location.href).origin===location.origin || image.crossOrigin
    ? Promise.resolve(sample(image))
    : new Promise<string|undefined>(resolve=>{
      const probe=new Image();probe.crossOrigin='anonymous';probe.fetchPriority='low';
      const finish=(value?:string)=>{clearTimeout(timer);probe.onload=probe.onerror=null;resolve(value)};
      const timer=setTimeout(()=>finish(),3000);
      probe.onload=()=>finish(sample(probe));probe.onerror=()=>finish();probe.src=src;
    });
  if(cache.size>=128)cache.delete(cache.keys().next().value!);
  cache.set(src,result);return result;
}
