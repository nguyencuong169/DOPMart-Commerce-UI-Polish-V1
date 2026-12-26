import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { generateProductThumbnails, removeProductThumbnails } from '../src/product-thumbnails.ts';

// The build only writes under its bundled project artwork, never the
// separately configured persistent production media volume.
const root = resolve('uploads/products');
let files = 0, created = 0, bytesSaved = 0;
async function walk(relative=''):Promise<void>{
  for(const entry of await readdir(resolve(root,relative),{withFileTypes:true})){
    if(entry.name.startsWith('.')||entry.isSymbolicLink())continue;
    const path=relative?relative+'/'+entry.name:entry.name;
    if(entry.isDirectory())await walk(path);
    else if(entry.isFile()&&/\.(?:png|jpe?g|webp)$/i.test(path)){
      files++;
      const result=await generateProductThumbnails(root,path);
      created+=result.created;bytesSaved+=result.bytesSaved;
      await removeProductThumbnails(root,path,true);
    }
  }
}
walk().then(()=>console.log(`Precomputed product images: ${files} originals, ${created} derivatives, ${bytesSaved} potential bytes saved across both sizes.`))
  .catch(error=>{if((error as NodeJS.ErrnoException).code==='ENOENT'&&files===0)console.log('No bundled images; skipping precomputation.');else throw error;});
